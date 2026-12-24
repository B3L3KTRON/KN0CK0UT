#include "Processor.h"
#include "Editor.h"
using namespace ko;

juce::AudioProcessor::BusesProperties Processor::buses()
{
    auto b = juce::AudioProcessor::BusesProperties().withOutput ("Main", juce::AudioChannelSet::stereo(), true);
    for (int i = 0; i < numAux; ++i) b = b.withOutput ("Out " + juce::String (i + 2), juce::AudioChannelSet::stereo(), false);
    return b;
}

juce::AudioProcessorValueTreeState::ParameterLayout Processor::layout()
{
    juce::AudioProcessorValueTreeState::ParameterLayout l; using F = juce::AudioParameterFloat; using R = juce::NormalisableRange<float>;
    auto add = [&] (const juce::String& id, const juce::String& n, float a, float b, float step = 0) { l.add (std::make_unique<F> (juce::ParameterID { id, 1 }, n, R (a, b, step), 0.0f)); };
    add ("mvol", juce::CharPointer_UTF8 ("Master Lautst\xc3\xa4rke"), -48, 12); add ("mfilt", "Master DJ-Filter", -1, 1);
    l.add (std::make_unique<juce::AudioParameterBool> (juce::ParameterID { "ko", 1 }, "K.O. halten", false));
    for (int i = 0; i < maxPads; ++i) { const auto k = "p" + juce::String (i + 1), n = "Pad " + juce::String (i + 1) + " "; add (k + "vol", n + "Pegel", -48, 12); add (k + "pan", n + "Panorama", -1, 1); add (k + "pitch", n + juce::String (juce::CharPointer_UTF8 ("Tonh\xc3\xb6he")), -24, 24); add (k + "filt", n + "Filter", -1, 1); add (k + "rev", n + "Hall", 0, 1); add (k + "dly", n + "Delay", 0, 1); l.add (std::make_unique<juce::AudioParameterBool> (juce::ParameterID { k + "mute", 1 }, n + "Stumm", false)); }
    return l;
}

Processor::Processor() : AudioProcessor (buses()), params (*this, nullptr, "params", layout())
{
    auto g = [&] (const juce::String& s) { return params.getRawParameterValue (s); };
    pVol = g ("mvol"); pFilt = g ("mfilt"); pKo = g ("ko"); for (int i = 0; i < maxPads; ++i) { const auto k = "p" + juce::String (i + 1); pp[(size_t) i] = { g (k + "vol"), g (k + "pan"), g (k + "pitch"), g (k + "filt"), g (k + "rev"), g (k + "dly"), g (k + "mute") }; }
    offAt.fill (-1); setLatencySamples (Engine::latency()); rnd = Rng ((uint32_t) juce::Random::getSystemRandom().nextInt());
    engine.onStep = [this] (int abs, int pat, int blk, double p, double k, bool q, bool d) { toUI ({ Event::step, abs, pat, blk, p, d ? -1.0 : q ? 2.0 : k }); };
    engine.onCombo = [this] (int c, int st) { toUI ({ Event::combo, c, st }); };
    engine.onHit = [this] (int l, float v, int off) { if (l < 0) return; toUI ({ Event::hit, l }); if (midiOut) { if (offAt[(size_t) l] >= 0) outMidi.addEvent (juce::MidiMessage::noteOff (1, 60 + l), off); outMidi.addEvent (juce::MidiMessage::noteOn (1, 60 + l, juce::jlimit (.01f, 1.0f, v)), off); offAt[(size_t) l] = off + (int) (getSampleRate() * .05); } };
}

bool Processor::isBusesLayoutSupported (const BusesLayout& l) const
{
    if (l.getMainOutputChannelSet() != juce::AudioChannelSet::stereo()) return false;
    for (int i = 1; i < l.outputBuses.size(); ++i) if (! l.outputBuses[i].isDisabled() && l.outputBuses[i] != juce::AudioChannelSet::stereo()) return false;
    return true;
}

void Processor::prepareToPlay (double sr, int block) { engine.prepare (sr, block); outMidi.ensureSize (4096); setLatencySamples (Engine::latency()); }

void Processor::processBlock (juce::AudioBuffer<float>& buf, juce::MidiBuffer& midi)
{
    juce::ScopedNoDenormals nd; const int total = buf.getNumSamples(); buf.clear(); if (total == 0) return;
    { const juce::SpinLock::ScopedTryLockType l (stateLock); if (l.isLocked()) { active = cur; if (aud) { audActive = aud; aud = nullptr; engine.audition (audActive, audGain); } } }
    if (! active) { midi.clear(); int a, b, c, d; toAudio.prepareToRead (toAudio.getNumReady(), a, b, c, d); toAudio.finishedRead (b + d); return; }
    const auto& S = *active; const double sr = getSampleRate();
    for (size_t i = 0; i < pp.size(); ++i) { mod.vol[i] = *pp[i].vol; mod.pan[i] = *pp[i].pan; mod.pitch[i] = *pp[i].pitch; mod.filt[i] = *pp[i].filt; mod.rev[i] = *pp[i].rev; mod.dly[i] = *pp[i].dly; mod.mute[i] = *pp[i].mute; }
    mod.mVol = *pVol; mod.mFilt = *pFilt;

    // Takt: Host, sonst eigener
    double bpm = S.bpm; bool host = false;
    if (hostSync) if (auto* ph = getPlayHead()) if (auto p = ph->getPosition()) if (p->getIsPlaying() && p->getPpqPosition()) { host = true; pos = *p->getPpqPosition() * 4; if (auto t = p->getBpm()) if (*t > 10) bpm = *t; }
    if (hostRuns && ! host) uiPlay = false;
    if (host) uiPlay = false; else if (restart.exchange (false)) { pos = startPos; engine.stopVoices(); }
    const bool run = host || uiPlay; hostRuns = host; running = run; bpmNow = bpm; engine.bpmOverride = bpm; engine.patOverride = patOverride;
    const double per = bpm / 60 * 4 / sr;

    outMidi.clear();
    auto playPad = [&] (int l, float v, int off) { if (! juce::isPositiveAndBelow (l, (int) S.pads.size())) return; engine.addPending (off, { l, 0, v, 0, 0, run ? (int) pos : 0 }); toUI ({ Event::note, l, 0, 0, pos + off * per, v }); };
    { int a, b, c, d; toAudio.prepareToRead (toAudio.getNumReady(), a, b, c, d); for (int i = 0; i < b; ++i) { auto& e = audioEv[(size_t) (a + i)]; playPad (e.a, (float) e.x, 0); } for (int i = 0; i < d; ++i) { auto& e = audioEv[(size_t) (c + i)]; playPad (e.a, (float) e.x, 0); } toAudio.finishedRead (b + d); }

    // Beatbox: 4 Schläge Einzähler, dann 8 Schläge Aufnahme
    if (boxArm.exchange (false)) { boxOn = true; boxT = 0; boxLast = -1; }
    if (boxOn) { const double beats = boxT * bpm / 60 / sr; const int b = (int) beats; if (b > boxLast && b < 4) { engine.click (b == 0, 0); boxLast = b; } boxT += total; boxBeats = beats; if (beats > 12.6) boxOn = false; }

    float* mainP[2] = { buf.getWritePointer (0), buf.getWritePointer (1) }; float* auxC[numAux][2] {}; float* const* auxP[numAux] {};
    for (int i = 0; i < numAux && i + 1 < getBusCount (false); ++i) if (auto* bus = getBus (false, i + 1); bus->isEnabled()) { const int c = getChannelIndexInProcessBlockBuffer (false, i + 1, 0); if (c + 1 < buf.getNumChannels()) { auxC[i][0] = buf.getWritePointer (c); auxC[i][1] = buf.getWritePointer (c + 1); auxP[i] = auxC[i]; } }

    for (const auto m : midi) { const auto msg = m.getMessage(); if (msg.isNoteOff() && msg.getNoteNumber() == 35) koMidi = false; if (! msg.isNoteOn()) continue; const int n = msg.getNoteNumber(), off = juce::jlimit (0, total - 1, m.samplePosition);
        if (n == 35) koMidi = true; else if (n >= 16 && n < 24) engine.wantCombo = n - 16; else if (n >= 24 && n < 32) patOverride = n - 24; else if (n >= 36 && n < 52) playPad (n - 36, msg.getFloatVelocity(), off); else if (n >= 60 && n < 76) playPad (n - 60, msg.getFloatVelocity(), off); }
    engine.koHeld = koMidi || koUi || *pKo > .5f;
    engine.process (S, mod, mainP, auxP, total, run, songOn, pos, per, rnd);
    if (run) pos += total * per;
    for (size_t l = 0; l < offAt.size(); ++l) if (offAt[l] >= 0) { if (offAt[l] < total) { outMidi.addEvent (juce::MidiMessage::noteOff (1, 60 + (int) l), offAt[l]); offAt[l] = -1; } else offAt[l] -= total; }
    midi.swapWith (outMidi);
}

void Processor::setJson (const juce::String& j)
{
    auto s = parseState (j, *bank); if (! s) return;
    { const juce::ScopedLock l (jsonLock); json = j; }
    patOverride = -1; const juce::SpinLock::ScopedLockType l (stateLock);
    keep.erase (std::remove_if (keep.begin(), keep.end(), [] (auto& k) { return k.use_count() == 1; }), keep.end()); // alte Zustände nie im Audio-Thread freigeben
    keep.push_back (s); cur = s;
}

juce::String Processor::getJson()
{
    const juce::ScopedLock l (jsonLock); if (const int p = patOverride; p >= 0 && json.isNotEmpty()) { auto v = juce::JSON::parse (json); if (auto* o = v.getDynamicObject()) { o->setProperty ("cur", p); json = juce::JSON::toString (v, true); } } return json;
}

void Processor::getStateInformation (juce::MemoryBlock& out)
{
    auto* o = new juce::DynamicObject(); juce::var root (o); const auto j = getJson(); o->setProperty ("v", 1); o->setProperty ("state", j); o->setProperty ("song", songOn.load()); o->setProperty ("sync", hostSync.load()); o->setProperty ("midiOut", midiOut.load()); o->setProperty ("w", editorW); o->setProperty ("h", editorH);
    if (auto x = params.copyState().createXml()) o->setProperty ("params", x->toString());
    juce::Array<juce::var> smp; for (auto& s : bank->list()) if (j.contains (juce::JSON::toString (juce::var (s.id)))) { auto* e = new juce::DynamicObject(); e->setProperty ("id", s.id); e->setProperty ("name", s.name); e->setProperty ("type", s.type); const auto m = Bank::pcm (s.s->d); e->setProperty ("d", juce::Base64::toBase64 (m.getData(), m.getSize())); smp.add (juce::var (e)); }
    o->setProperty ("samples", smp); juce::MemoryOutputStream os (out, false); juce::GZIPCompressorOutputStream z (os, 6); z << juce::JSON::toString (root, true); z.flush();
}

void Processor::setStateInformation (const void* d, int n)
{
    juce::MemoryInputStream is (d, (size_t) n, false); juce::GZIPDecompressorInputStream z (is); const auto r = juce::JSON::parse (z.readEntireStreamAsString()); if (! r.isObject()) return;
    if (auto* a = r["samples"].getArray()) for (auto& e : *a) { juce::MemoryOutputStream m; if (juce::Base64::convertFromBase64 (m, e["d"].toString())) bank->add (e["id"].toString(), e["name"].toString(), e["type"].toString(), m.getMemoryBlock()); }
    if (auto x = juce::parseXML (r["params"].toString())) params.replaceState (juce::ValueTree::fromXml (*x));
    songOn = (bool) r["song"]; hostSync = (bool) r.getProperty ("sync", true); midiOut = (bool) r["midiOut"]; editorW = r.getProperty ("w", 1240); editorH = r.getProperty ("h", 900); setJson (r["state"].toString()); ++stateVersion;
}

juce::AudioProcessorEditor* Processor::createEditor() { return new Editor (*this); }
juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter() { return new Processor(); }

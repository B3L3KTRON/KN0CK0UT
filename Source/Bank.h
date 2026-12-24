// Klangbibliothek, eigene Samples, Kick-Synth-Cache. Von allen Instanzen geteilt, nie im Audio-Thread benutzt.
#pragma once
#include "Engine.h"

namespace ko
{
class Bank
{
public:
    struct Own { juce::String id, name, type; SP s; };
    Bank() { load(); }

    SP get (const juce::String& id)
    {
        const juce::ScopedLock sl (lock);
        if (auto it = own.find (id); it != own.end()) return it->second.s;
        if (! id.startsWithChar ('f') || id.length() < 2 || ! id.substring (1).containsOnly ("0123456789")) return {};
        if (auto it = lib.find (id); it != lib.end()) return it->second;
        const int n = id.substring (1).getIntValue(); int t = 0, k = n; while (t < numTypes && k >= typeCount[t]) k -= typeCount[t++]; if (t >= numTypes) return {};
        return lib[id] = std::make_shared<Smp> (Smp { synth::make (t, Rng ((uint32_t) (1000 + n * 7919))) });
    }
    SP kick (const synth::Kick& k)
    {
        const juce::ScopedLock sl (lock); juce::String key; for (double x : { k.f0, k.f1, k.sweep, k.dec, k.click, k.drive }) key << juce::String (x, 4) << ",";
        if (kicks.size() > 60) for (auto it = kicks.begin(); it != kicks.end();) it = it->second.use_count() == 1 ? kicks.erase (it) : std::next (it);
        auto& s = kicks[key]; if (! s) s = std::make_shared<Smp> (Smp { synth::kickSynth (k) }); return s;
    }
    void add (const juce::String& id, const juce::String& name, const juce::String& type, const juce::MemoryBlock& pcm, bool persist = true)
    {
        const juce::ScopedLock sl (lock); if (own.count (id) || pcm.getSize() < 4 || pcm.getSize() > 2 * 44100 * 60) return;
        Buf d (pcm.getSize() / 2); auto* p = static_cast<const char*> (pcm.getData()); for (size_t i = 0; i < d.size(); ++i) d[i] = (float) (juce::int16) juce::ByteOrder::littleEndianShort (p + 2 * i) / 32767.0f;
        own[id] = { id, name, type, std::make_shared<Smp> (Smp { std::move (d) }) };
        if (! persist) return;
        dir().createDirectory(); juce::FileOutputStream o (dir().getChildFile (juce::String::toHexString (id.hashCode64()) + ".kos"));
        if (o.openedOk()) { o.setPosition (0); o.truncate(); o.writeString (id); o.writeString (name); o.writeString (type); o.write (pcm.getData(), pcm.getSize()); }
    }
    static juce::MemoryBlock pcm (const Buf& d) { juce::MemoryBlock m (d.size() * 2); auto* p = static_cast<juce::int16*> (m.getData()); for (size_t i = 0; i < d.size(); ++i) p[i] = (juce::int16) juce::ByteOrder::swapIfBigEndian ((juce::uint16) (juce::int16) juce::roundToInt (juce::jlimit (-1.0f, 1.0f, d[i]) * 32767.0f)); return m; }
    std::optional<Own> find (const juce::String& id) { const juce::ScopedLock sl (lock); if (auto it = own.find (id); it != own.end()) return it->second; return {}; }
    std::vector<Own> list() { const juce::ScopedLock sl (lock); std::vector<Own> v; for (auto& o : own) v.push_back (o.second); return v; }

private:
    static juce::File dir()
    {
        auto d = juce::File::getSpecialLocation (juce::File::userApplicationDataDirectory);
       #if JUCE_MAC
        d = d.getChildFile ("Application Support");
       #endif
        return d.getChildFile ("KN0CK0UT").getChildFile ("Samples");
    }
    void load() { for (auto& f : dir().findChildFiles (juce::File::findFiles, false, "*.kos")) { juce::FileInputStream i (f); if (! i.openedOk()) continue; const auto id = i.readString(), name = i.readString(), type = i.readString(); juce::MemoryBlock m; i.readIntoMemoryBlock (m); add (id, name, type, m, false); } }
    juce::CriticalSection lock; std::map<juce::String, SP> lib, kicks; std::map<juce::String, Own> own;
};

// Gewichtsklasse: formt alle Pads gemeinsam (wie heft() in ui/engine.js)
inline void heft (Pad& p, float w)
{
    if (w == 0) return; const bool hi = isTime (p.type); const float u = -w;
    if (p.vol > -48) p.vol += w > 0 ? -4 * w : 4 * u;
    if (w > 0) { p.pitch -= (hi ? 1.5f : 3.0f) * w; p.dec = std::min (1.0f, p.dec * (1 + .5f * w)); p.punch = std::min (1.0f, p.punch + .35f * w); p.drive = std::min (1.0f, p.drive + (hi ? .06f : .22f) * w); }
    else { p.pitch += (hi ? 2.0f : 4.0f) * u; p.dec *= 1 - .45f * u; p.drive *= 1 - u; p.hp = std::max (p.hp, 20 * std::pow (5.0f, u)); }
}

// JSON der Oberfläche -> Engine-Zustand
inline StateP parseState (const juce::String& json, Bank& bank)
{
    const auto j = juce::JSON::parse (json); if (! j.isObject()) return {};
    auto S = std::make_shared<State>(); auto num = [] (const juce::var& o, const char* k, double d) { const auto v = o.getProperty (k, d); const double x = v.isVoid() ? d : (double) v; return std::isfinite (x) ? x : d; };
    S->bpm = juce::jlimit (30.0, 300.0, num (j, "bpm", 120)); S->swing = juce::jlimit (0.0, 70.0, num (j, "swing", 0)); S->cur = juce::jlimit (0, 7, (int) num (j, "cur", 0));
    if (auto* a = j["pads"].getArray()) for (auto& p : *a)
    {
        if (S->pads.size() >= (size_t) maxPads) break; Pad d; d.type = typeFrom (p["type"].toString()); d.m = (bool) p["m"]; d.so = (bool) p["so"];
        const auto f = [&] (const char* k, double def, double lo, double hi) { return (float) juce::jlimit (lo, hi, num (p, k, def)); };
        d.vol = f ("vol", 0, -48, 12); d.pan = f ("pan", 0, -1, 1); d.pitch = f ("pitch", 0, -48, 48); d.att = f ("att", 0, 0, 2); d.dec = f ("dec", 1, .01, 1); d.punch = f ("punch", 0, 0, 1); d.drive = f ("drive", 0, 0, 1); d.crush = f ("crush", 0, 0, 1);
        d.hp = f ("hp", 20, 20, 8000); d.cut = f ("cut", 20000, 100, 20000); d.res = f ("res", .7, .5, 12); d.rev = f ("rev", 0, 0, 1); d.dly = f ("dly", 0, 0, 1); d.duck = f ("duck", 0, 0, 1); d.mix2 = f ("mix2", .7, 0, 1); d.start = f ("start", 0, 0, 1); d.choke = (int) f ("choke", 0, 0, 4); d.out = (int) f ("out", 0, 0, numAux);
        if (const auto k = p["ks"]; k.isObject()) d.a = bank.kick ({ juce::jlimit (20.0, 5000.0, num (k, "f0", 220)), juce::jlimit (15.0, 1000.0, num (k, "f1", 50)), juce::jlimit (.001, 1.0, num (k, "sweep", .03)), juce::jlimit (.01, 3.0, num (k, "dec", .3)), juce::jlimit (0.0, 1.0, num (k, "click", .3)), juce::jlimit (.5, 20.0, num (k, "drive", 1)) });
        else d.a = bank.get (p["s"].toString());
        if (p["s2"].isString()) d.b = bank.get (p["s2"].toString());
        if (auto* pa = p["path"].getArray()) for (auto& id : *pa) if (auto x = bank.get (id.toString()); x && d.path.size() < 16) d.path.push_back (x);
        d.pb = juce::jlimit (1, 64, (int) num (p, "pb", 16)); heft (d, (float) juce::jlimit (-1.0, 1.0, num (j, "weight", 0)));
        S->pads.push_back (std::move (d));
    }
    S->cond = juce::jlimit (0.0, 1.0, num (j, "cond", 0)); if (const auto q = j["spar"]; q.isObject()) { S->spar = (bool) q["on"]; S->foe = juce::jlimit (0, 2, (int) num (q, "k", 0)); S->sparSeed = (uint32_t) num (q, "seed", 0); }
    if (auto* a = j["combos"].getArray()) for (auto& c : *a) { if (S->combos.size() >= 8) break; Combo C; C.len = juce::jlimit (1, 64, (int) num (c, "len", 4)); if (auto* h = c["h"].getArray()) for (auto& x : *h) if (x.size() >= 4 && C.h.size() < 256) C.h.push_back ({ typeFrom (x[0].toString()), juce::jlimit (0.0, 64.0, (double) x[1]), (float) juce::jlimit (0.0, 1.0, (double) x[2]), (float) (double) x[3] }); S->combos.push_back (std::move (C)); }
    if (auto* a = j["pats"].getArray()) for (auto& p : *a)
    {
        Pattern P; P.bars = juce::jlimit (1, 4, (int) num (p, "bars", 2));
        if (auto* ls = p["ln"].getArray()) for (auto& l : *ls)
        {
            Lane L; L.len = juce::jlimit (0, 64, (int) num (l, "len", 0));
            if (auto* st = l["st"].getArray()) for (int i = 0; i < std::min (64, st->size()); ++i) { const auto& s = st->getReference (i); if (! s.isObject()) continue; auto& t = L.st[(size_t) i]; t.on = true; t.v = (float) num (s, "v", .85); t.c = (float) num (s, "c", 1); t.r = juce::jlimit (1, 8, (int) num (s, "r", 1)); t.n = (float) juce::jlimit (-.45, .45, num (s, "n", 0)); t.p = (int) num (s, "p", 0); t.a = (float) juce::jlimit (-1.0, 1.0, num (s, "a", 0)); t.w = juce::jlimit (0, 10, (int) num (s, "w", 0)); }
            P.ln.push_back (std::move (L));
        }
        S->pats.push_back (std::move (P));
    }
    if (auto* a = j["song"].getArray()) for (auto& e : *a)
    {
        Section c; c.bars = juce::jlimit (1, 64, (int) num (e, "bars", 4)); c.pat = juce::jlimit (0, 7, (int) num (e, "pat", 0)); c.fill = juce::jlimit (0, 2, (int) num (e, "fill", 0)); c.build = (bool) e["build"]; c.mute.assign ((size_t) maxPads, false);
        if (auto* m = e["mute"].getArray()) for (auto& x : *m) if (juce::isPositiveAndBelow ((int) x, maxPads)) c.mute[(size_t) (int) x] = true;
        for (int b = 0; b < c.bars; ++b) S->bars.push_back ({ (int) S->song.size(), b }); S->song.push_back (std::move (c));
    }
    const auto m = j["master"]; S->mVol = (float) num (m, "vol", 0); S->mTone = (float) juce::jlimit (-1.3, 1.3, num (m, "tone", 0) - .3 * juce::jlimit (-1.0, 1.0, num (j, "weight", 0))); S->mDrive = (float) juce::jlimit (0.0, 1.0, num (m, "drive", 0)); S->mComp = (float) juce::jlimit (0.0, 1.0, num (m, "comp", 0)); S->mFb = (float) juce::jlimit (0.0, .9, num (m, "fb", .4));
    return S;
}

//==============================================================================
struct Export
{
    // lane < 0: ganzer Mix. Ein Loop wird doppelt gerechnet und die zweite Runde behalten, so sind Hallfahnen eingewickelt.
    static juce::AudioBuffer<float> render (const State& S, bool song, int lane = -1)
    {
        Engine e; e.stem = lane; e.perform = false; e.prepare (SR, 512); Rng r (42); const Mod mod; const double st = 60 / S.bpm / 4, per = 1 / (st * SR);
        const int steps = song ? (int) S.bars.size() * 16 : S.pats.empty() ? 0 : S.pats[(size_t) S.cur].len() * 2, body = juce::roundToInt (steps * st * SR), lat = lane >= 0 ? 0 : Engine::latency(), total = body + (song ? (int) (2.5 * SR) : 0) + lat;
        juce::AudioBuffer<float> b (2, std::max (1, total)); b.clear();
        for (int o = 0; o < total; o += 512) { const int n = std::min (512, total - o), run = std::min (n, body - o); float* p[] = { b.getWritePointer (0, o), b.getWritePointer (1, o) }; juce::ignoreUnused (run); const bool on = o < body; e.process (on ? S : tail (S), mod, p, nullptr, n, true, song, o * per, per, r); }
        const int from = (song ? 0 : body / 2) + lat, len = song ? total - lat : body - body / 2; juce::AudioBuffer<float> out (2, std::max (1, len)); for (int c = 0; c < 2; ++c) out.copyFrom (c, 0, b, c, from, len); return out;
    }
    static bool wav (const juce::File& f, const juce::AudioBuffer<float>& b)
    {
        f.deleteFile(); auto os = f.createOutputStream(); if (! os) return false; juce::WavAudioFormat w; std::unique_ptr<juce::AudioFormatWriter> wr (w.createWriterFor (os.get(), SR, 2, 24, {}, 0)); if (! wr) return false; os.release(); return wr->writeFromAudioSampleBuffer (b, 0, b.getNumSamples());
    }
    static bool midi (const juce::File& f, const State& S, bool song)
    {
        juce::MidiMessageSequence q; q.addEvent (juce::MidiMessage::tempoMetaEvent (juce::roundToInt (6e7 / S.bpm))); Rng r (42); Hits h; const int n = song ? (int) S.bars.size() * 16 : S.pats[(size_t) S.cur].len();
        for (int i = 0; i < n; ++i) { seqStep (S, i, song, r, nullptr, h);
            for (auto& x : h) { const double t = std::max (0.0, (i + x.o) * 120); const int k = typeNote[S.pads[(size_t) x.l].type]; q.addEvent (juce::MidiMessage::noteOn (10, k, juce::jlimit (.01f, 1.0f, x.v)), t); q.addEvent (juce::MidiMessage::noteOff (10, k), t + 50); } }
        auto e = juce::MidiMessage::endOfTrack(); e.setTimeStamp (n * 120.0); q.addEvent (e); q.updateMatchedPairs(); juce::MidiFile m; m.setTicksPerQuarterNote (480); m.addTrack (q); f.deleteFile(); juce::FileOutputStream o (f); return o.openedOk() && m.writeTo (o);
    }
    static juce::Array<juce::File> make (const State& S, const juce::String& kind, const juce::File& folder)
    {
        juce::Array<juce::File> r; const bool song = kind == "song" || kind == "smidi"; if (song ? S.bars.empty() : S.pats.empty()) return r; folder.createDirectory();
        const auto base = "KN0CK0UT_" + juce::String (S.bpm, 2).trimCharactersAtEnd ("0").trimCharactersAtEnd (".") + "bpm_" + (song ? juce::String ("Song") : juce::String::charToString ((juce::juce_wchar) ('A' + S.cur)));
        if (kind == "wav" || kind == "song") { auto f = folder.getChildFile (base + ".wav"); if (wav (f, render (S, song))) r.add (f); }
        if (kind == "midi" || kind == "smidi") { auto f = folder.getChildFile (base + ".mid"); if (midi (f, S, song)) r.add (f); }
        if (kind == "stems") for (size_t l = 0; l < S.pads.size(); ++l) { bool any = false; if (l < S.pats[(size_t) S.cur].ln.size()) for (auto& s : S.pats[(size_t) S.cur].ln[l].st) any = any || s.on; if (! any || S.pads[l].m) continue; auto f = folder.getChildFile (base + "_" + juce::String ((int) l + 1).paddedLeft ('0', 2) + "_" + typeName[S.pads[l].type] + ".wav"); if (wav (f, render (S, false, (int) l))) r.add (f); }
        return r;
    }
private:
    static const State& tail (const State& s) { static thread_local State e; e.bpm = s.bpm; e.pads = s.pads; e.pats.clear(); e.song.clear(); e.bars.clear(); e.mVol = s.mVol; e.mTone = s.mTone; e.mDrive = s.mDrive; e.mComp = s.mComp; e.mFb = s.mFb; return e; }
};
} // namespace ko

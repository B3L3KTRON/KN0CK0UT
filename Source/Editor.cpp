#include "Editor.h"
#include <BinaryData.h>
using namespace juce;

static const Colour ground (0xffd9d8d2), ink (0xff1b1b1a), red (0xffe0360f), keyCol (0xfff4f3ed);
static constexpr int stripH = 38;
// Reines ASCII ausliefern, damit Umlaute nie von der Zeichensatz-Erkennung der Web-Ansicht abhängen
static String ascii (const String& t, bool js) { MemoryOutputStream o; for (auto c = t.getCharPointer(); ! c.isEmpty();) { const auto ch = c.getAndAdvance(); if (ch < 128) o.writeByte ((char) ch); else if (js) o << "\\u" << String::toHexString ((int) ch).paddedLeft ('0', 4); else o << "&#" << (int) ch << ";"; } return o.toString(); }
static Font font (float h, bool bold = false) { return Font (FontOptions (h, bold ? Font::bold : Font::plain)); }

Editor::Editor (Processor& pr) : AudioProcessorEditor (pr), p (pr), version (pr.stateVersion),
    web (WebBrowserComponent::Options().withNativeIntegrationEnabled().withKeepPageLoadedWhenBrowserIsHidden()
         .withResourceProvider ([this] (const String& s) { return resource (s); })
         .withNativeFunction ("ko", [this] (const Array<var>& a, WebBrowserComponent::NativeFunctionCompletion done) { auto r = call (a, done); if (done) done (r); }))
{
    const std::pair<const char*, const char*> chips[] = { { "Loop WAV", "wav" }, { "Stems", "stems" }, { "MIDI", "midi" }, { "Song WAV", "song" }, { "Song MIDI", "smidi" } };
    for (auto& c : chips) addAndMakeVisible (strip.add (new Chip (*this, c.first, c.second)));
    if (! JUCEApplicationBase::isStandaloneApp()) addAndMakeVisible (strip.add (new Tick ("Host-Sync", p.hostSync)));
    addAndMakeVisible (strip.add (new Tick ("MIDI Out", p.midiOut)));
    const int w = p.editorW, h = p.editorH; addAndMakeVisible (web); setResizable (true, true); setResizeLimits (720, 520, 2600, 1800); setSize (jlimit (720, 2600, w), jlimit (520, 1800, h));
    web.goToURL (WebBrowserComponent::getResourceProviderRoot()); startTimerHz (40);
}

std::optional<WebBrowserComponent::Resource> Editor::resource (const String& path)
{
    auto wrap = [] (const void* d, size_t n, const char* mime) { auto* b = static_cast<const std::byte*> (d); return WebBrowserComponent::Resource { std::vector<std::byte> (b, b + n), mime }; };
    const auto f = path == "/" || path.isEmpty() ? String ("index.html") : URL::removeEscapeChars (path.trimCharactersAtStart ("/"));
    if (f.startsWith ("sample/")) { if (auto o = p.bank->find (f.substring (7))) { const auto m = ko::Bank::pcm (o->s->d); return wrap (m.getData(), m.getSize(), "application/octet-stream"); } return {}; }
    if (f == "mic") { const auto m = ko::Bank::pcm (micData); return wrap (m.getData(), m.getSize(), "application/octet-stream"); }
    for (int i = 0; i < BinaryData::namedResourceListSize; ++i)
        if (f == BinaryData::originalFilenames[i])
        {
            int n = 0; const char* d = BinaryData::getNamedResource (BinaryData::namedResourceList[i], n);
            if (f == "index.html")
            {
                auto h = String::fromUTF8 (d, n).replace ("<script src=\"app.js\"></script>", "<script src=\"host.js\"></script><script src=\"app.js\"></script>");
                const int a = h.indexOf ("<link rel=\"stylesheet\""); if (a >= 0) h = h.substring (0, a) + h.substring (h.indexOf (a, ">") + 1); // Schrift liegt bei, kein Netzzugriff
                h = ascii (h, false); return wrap (h.toRawUTF8(), h.getNumBytesAsUTF8(), "text/html");
            }
            if (f.endsWith (".js")) { const auto j = ascii (String::fromUTF8 (d, n), true); return wrap (j.toRawUTF8(), j.getNumBytesAsUTF8(), "text/javascript"); }
            return wrap (d, (size_t) n, f.endsWith (".woff2") ? "font/woff2" : "application/octet-stream");
        }
    return {};
}

var Editor::call (const Array<var>& a, WebBrowserComponent::NativeFunctionCompletion& done)
{
    const auto c = a[0].toString(); auto arg = [&] (int i) { return i < a.size() ? a[i] : var(); };
    if (c == "init")
    {
        auto* o = new DynamicObject(); var r (o); Array<var> own; for (auto& s : p.bank->list()) { auto* e = new DynamicObject(); e->setProperty ("id", s.id); e->setProperty ("name", s.name); e->setProperty ("type", s.type); own.add (var (e)); }
        o->setProperty ("own", own); o->setProperty ("state", p.getJson()); o->setProperty ("song", p.songOn.load()); o->setProperty ("app", JUCEApplicationBase::isStandaloneApp()); return r;
    }
    if (c == "state") { p.setJson (arg (1).toString()); p.updateHostDisplay (AudioProcessorListener::ChangeDetails().withNonParameterStateChanged (true)); }
    if (c == "play") { p.songOn = (bool) arg (2); p.play ((bool) arg (1), (int) arg (3)); }
    if (c == "song") p.songOn = (bool) arg (1);
    if (c == "trig") p.push ({ Event::note, (int) arg (1), 0, 0, (double) arg (2) });
    if (c == "ko") p.koUi = (bool) arg (1);
    if (c == "fire") p.fire ((int) arg (1));
    if (c == "audition") p.audition (arg (1).toString(), (float) (double) arg (2));
    if (c == "sample") { MemoryOutputStream m; if (Base64::convertFromBase64 (m, arg (4).toString())) p.bank->add (arg (1).toString(), arg (2).toString(), arg (3).toString(), m.getMemoryBlock()); }
    if (c == "export") { exportTo (arg (1).toString(), std::move (done)); done = nullptr; }
    if (c == "mic")
    {
        auto d = std::move (done); done = nullptr; Component::SafePointer<Editor> self (this);
        RuntimePermissions::request (RuntimePermissions::recordAudio, [self, d] (bool ok) { if (! self) return; if (! ok) { d ("Kein Mikrofonzugriff. Freigabe in den Systemeinstellungen unter Datenschutz, Mikrofon."); return; } const auto e = self->mic.open(); if (e.isEmpty()) { self->boxing = true; self->p.boxBeats = -1; self->p.boxArm = true; } d (e); });
    }
    return {};
}

void Editor::exportTo (const String& kind, WebBrowserComponent::NativeFunctionCompletion done)
{
    auto s = p.state(); if (! s) { done ("Noch nichts zum Exportieren."); return; }
    chooser = std::make_unique<FileChooser> ("Export: Zielordner", File::getSpecialLocation (File::userDesktopDirectory)); Component::SafePointer<Editor> self (this);
    chooser->launchAsync (FileBrowserComponent::openMode | FileBrowserComponent::canSelectDirectories, [self, s, kind, done] (const FileChooser& fc) { const auto dir = fc.getResult(); if (! self) return; if (dir == File()) { done ("Export abgebrochen."); return; } const auto f = ko::Export::make (*s, kind, dir); done (f.isEmpty() ? String ("Es wurde nichts geschrieben.") : f.size() == 1 ? f[0].getFileName() + " gespeichert." : String (f.size()) + " Dateien gespeichert."); });
}

void Editor::timerCallback()
{
    if (version != p.stateVersion) { version = p.stateVersion; for (auto* c : strip) c->repaint(); web.goToURL (WebBrowserComponent::getResourceProviderRoot()); return; }
    auto* o = new DynamicObject(); var r (o); Array<var> hits, notes, combos; var step; bool drop = false; bool any = false;
    p.drain ([&] (const Event& e) { any = true; if (e.k == Event::step) { step = Array<var> { e.a, e.b, e.c, e.x, e.y == 2.0 ? 1.0 : jmax (0.0, e.y), e.y == 2.0 }; drop = drop || e.y < 0; } if (e.k == Event::combo) combos.add (Array<var> { e.a, e.b }); if (e.k == Event::hit) hits.add (e.a); if (e.k == Event::note) notes.add (Array<var> { e.a, e.x, e.y }); });
    o->setProperty ("hits", hits); o->setProperty ("notes", notes); o->setProperty ("combos", combos); o->setProperty ("drop", drop); if (! step.isVoid()) o->setProperty ("step", step);
    o->setProperty ("play", p.running.load()); o->setProperty ("host", p.hostRuns.load()); o->setProperty ("bpm", p.bpmNow.load()); o->setProperty ("cur", p.patOverride.load());
    if (boxing)
    {
        const double b = p.boxBeats; o->setProperty ("box", b); if (b >= 4 && mic.mark < 0) mic.mark = (int) mic.idx;
        if (b > 12.4) { boxing = false; micData = mic.take (8.4 * 60 / p.bpmNow); mic.close(); p.boxBeats = -1; o->setProperty ("mic", true); }
    }
    juce::ignoreUnused (any); web.emitEventIfBrowserIsVisible ("ko", r);
}

void Editor::paint (Graphics& g) { g.fillAll (ground); g.setColour (ink.withAlpha (.7f)); g.setFont (font (14)); g.drawText ("In die DAW ziehen", 16, getHeight() - stripH, 130, stripH, Justification::centredLeft); }
void Editor::resized()
{
    p.editorW = getWidth(); p.editorH = getHeight(); auto b = getLocalBounds(); auto s = b.removeFromBottom (stripH).withTrimmedLeft (146).withTrimmedRight (24); web.setBounds (b);
    for (auto* c : strip) if (dynamic_cast<Chip*> (c)) { c->setBounds (s.removeFromLeft (86).reduced (0, 5)); s.removeFromLeft (6); }
    for (int i = strip.size(); --i >= 0;) if (dynamic_cast<Tick*> (strip[i])) strip[i]->setBounds (s.removeFromRight (104).reduced (0, 5));
}
void Editor::Chip::paint (Graphics& g) { g.setColour (keyCol); g.fillRoundedRectangle (getLocalBounds().toFloat(), 4); g.setColour (ink); g.setFont (font (13.5f)); g.drawText (text, getLocalBounds(), Justification::centred); }
void Editor::Chip::mouseDrag (const MouseEvent& e)
{
    if (dragging || e.getDistanceFromDragStart() < 5) return; dragging = true; auto s = ed.p.state(); if (! s) return;
    StringArray f; for (auto& x : ko::Export::make (*s, kind, File::getSpecialLocation (File::tempDirectory).getChildFile ("KN0CK0UT").getChildFile (String::toHexString (Time::currentTimeMillis())))) f.add (x.getFullPathName());
    if (! f.isEmpty()) DragAndDropContainer::performExternalDragDropOfFiles (f, false, this);
}
void Editor::Tick::paint (Graphics& g) { auto b = getLocalBounds().toFloat(); auto k = b.removeFromLeft (18).withSizeKeepingCentre (14, 14); g.setColour (val ? red : keyCol); g.fillRoundedRectangle (k, 3); g.setColour (ink); g.setFont (font (13.5f)); g.drawText (text, b.withTrimmedLeft (5), Justification::centredLeft); }

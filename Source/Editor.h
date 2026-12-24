#pragma once
#include "Processor.h"
#include <juce_gui_extra/juce_gui_extra.h>

// Beatbox-Aufnahme über den Standardeingang, unabhängig vom Host
class Mic : public juce::AudioIODeviceCallback
{
public:
    ~Mic() override { close(); }
    juce::String open() { close(); buf.assign (48000 * 60, 0.0f); idx = 0; mark = -1; const auto e = dm.initialise (1, 0, nullptr, true); if (e.isNotEmpty() || dm.getCurrentAudioDevice() == nullptr) return "Kein Audioeingang gefunden."; dm.addAudioCallback (this); return {}; }
    void close() { dm.removeAudioCallback (this); dm.closeAudioDevice(); }
    void audioDeviceIOCallbackWithContext (const float* const* in, int ni, float* const* out, int no, int n, const juce::AudioIODeviceCallbackContext&) override { for (int c = 0; c < no; ++c) if (out[c]) juce::FloatVectorOperations::clear (out[c], n); int i = idx; if (ni > 0 && in[0]) for (int k = 0; k < n && i < (int) buf.size(); ++k) buf[(size_t) i++] = in[0][k]; idx = i; }
    void audioDeviceAboutToStart (juce::AudioIODevice* d) override { rate = d->getCurrentSampleRate(); }
    void audioDeviceStopped() override {}
    ko::Buf take (double seconds) { const int from = std::max (0, (int) mark), n = std::min ((int) (seconds * rate), (int) idx - from); if (n < 100) return {}; ko::Buf o ((size_t) (n * ko::SR / rate)); juce::LagrangeInterpolator().process (rate / ko::SR, buf.data() + from, o.data(), (int) o.size(), n, 0); return o; }
    std::atomic<int> idx { 0 }, mark { -1 };
private:
    juce::AudioDeviceManager dm; ko::Buf buf; double rate = 44100;
};

class Editor : public juce::AudioProcessorEditor, public juce::DragAndDropContainer, private juce::Timer
{
public:
    explicit Editor (Processor&);
    ~Editor() override { p.koUi = false; stopTimer(); }
    void paint (juce::Graphics&) override;
    void resized() override;
private:
    struct Chip : juce::Component { Chip (Editor& e, juce::String t, juce::String k) : ed (e), text (std::move (t)), kind (std::move (k)) { setMouseCursor (juce::MouseCursor::DraggingHandCursor); setTitle (text); } void paint (juce::Graphics&) override; void mouseDrag (const juce::MouseEvent&) override; void mouseUp (const juce::MouseEvent&) override { dragging = false; } Editor& ed; juce::String text, kind; bool dragging = false; };
    struct Tick : juce::Component { Tick (juce::String t, std::atomic<bool>& v) : text (std::move (t)), val (v) { setTitle (text); } void paint (juce::Graphics&) override; void mouseUp (const juce::MouseEvent&) override { val = ! val; repaint(); } juce::String text; std::atomic<bool>& val; };
    void timerCallback() override;
    juce::var call (const juce::Array<juce::var>&, juce::WebBrowserComponent::NativeFunctionCompletion&);
    std::optional<juce::WebBrowserComponent::Resource> resource (const juce::String&);
    void exportTo (const juce::String& kind, juce::WebBrowserComponent::NativeFunctionCompletion);
    Processor& p; Mic mic; ko::Buf micData; bool boxing = false; int version;
    std::unique_ptr<juce::FileChooser> chooser; juce::OwnedArray<juce::Component> strip; juce::WebBrowserComponent web;
    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (Editor)
};

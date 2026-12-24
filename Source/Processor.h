#pragma once
#include <juce_audio_utils/juce_audio_utils.h>
#include "Bank.h"

struct Event { enum Kind { step, hit, note, combo } k; int a = 0, b = 0, c = 0; double x = 0, y = 0; };

class Processor : public juce::AudioProcessor
{
public:
    Processor();
    void prepareToPlay (double, int) override;
    void releaseResources() override {}
    bool isBusesLayoutSupported (const BusesLayout&) const override;
    void processBlock (juce::AudioBuffer<float>&, juce::MidiBuffer&) override;
    juce::AudioProcessorEditor* createEditor() override;
    bool hasEditor() const override { return true; }
    const juce::String getName() const override { return "KN0CK0UT"; }
    bool acceptsMidi() const override { return true; }
    bool producesMidi() const override { return true; }
    double getTailLengthSeconds() const override { return 3; }
    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram (int) override {}
    const juce::String getProgramName (int) override { return {}; }
    void changeProgramName (int, const juce::String&) override {}
    void getStateInformation (juce::MemoryBlock&) override;
    void setStateInformation (const void*, int) override;

    // Oberfläche
    void setJson (const juce::String&);
    juce::String getJson();
    ko::StateP state() { const juce::SpinLock::ScopedLockType l (stateLock); return cur; }
    void play (bool on, int bar) { startPos = bar * 16.0; uiPlay = on; restart = on; }
    void push (const Event& e) { int a, b, c, d; toAudio.prepareToWrite (1, a, b, c, d); if (b) { audioEv[(size_t) a] = e; toAudio.finishedWrite (1); } }
    void audition (const juce::String& id, float gain) { if (auto s = bank->get (id)) { const juce::SpinLock::ScopedLockType l (stateLock); aud = s; audGain = gain; } }
    template <class F> void drain (F&& f) { int a, b, c, d; toUi.prepareToRead (toUi.getNumReady(), a, b, c, d); for (int i = 0; i < b; ++i) f (uiEv[(size_t) (a + i)]); for (int i = 0; i < d; ++i) f (uiEv[(size_t) (c + i)]); toUi.finishedRead (b + d); }

    std::atomic<bool> uiPlay { false }, songOn { false }, hostSync { true }, midiOut { false }, hostRuns { false }, running { false };
    std::atomic<double> bpmNow { 120 }, boxBeats { -1 }; // boxBeats: Einzähler/Beatbox-Aufnahme in Schlägen, -1 = aus
    std::atomic<bool> boxArm { false };
    void fire (int c) { engine.wantCombo = c; }
    std::atomic<bool> koUi { false };
    std::atomic<int> patOverride { -1 }, stateVersion { 0 };
    juce::SharedResourcePointer<ko::Bank> bank;
    int editorW = 1240, editorH = 900;

private:
    static BusesProperties buses();
    static juce::AudioProcessorValueTreeState::ParameterLayout layout();
    void toUI (const Event& e) { int a, b, c, d; toUi.prepareToWrite (1, a, b, c, d); if (b) { uiEv[(size_t) a] = e; toUi.finishedWrite (1); } }
    juce::AudioProcessorValueTreeState params;
    struct PadParams { std::atomic<float>*vol, *pan, *pitch, *filt, *rev, *dly, *mute; }; std::array<PadParams, ko::maxPads> pp; std::atomic<float>*pVol, *pFilt, *pKo; bool koMidi = false;
    ko::Engine engine; ko::Mod mod; ko::Rng rnd { 1 };
    juce::SpinLock stateLock; ko::StateP cur, active; std::vector<ko::StateP> keep; juce::String json; juce::CriticalSection jsonLock; ko::SP aud, audActive; float audGain = 1;
    std::atomic<double> startPos { 0 }; std::atomic<bool> restart { false }; double pos = 0, boxT = 0; bool boxOn = false; int boxLast = -1;
    std::array<int, ko::maxPads> offAt {}; juce::MidiBuffer outMidi;
    juce::AbstractFifo toUi { 1024 }, toAudio { 128 }; std::array<Event, 1024> uiEv; std::array<Event, 128> audioEv;
    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (Processor)
};

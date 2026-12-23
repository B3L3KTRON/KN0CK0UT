// KN0CK0UT – Audio-Engine: Klangsynthese, Sequencer, Stimmen, Kanalzüge, Master.
// Synthese und Schrittlogik entsprechen 1:1 ui/engine.js, damit Karte und Klang zusammenpassen.
#pragma once
#include <juce_dsp/juce_dsp.h>
#include <juce_audio_basics/juce_audio_basics.h>
#include <map>
#include <memory>
#include <vector>

namespace ko
{
constexpr double SR = 44100.0;
constexpr int maxPads = 16, numAux = 7;
constexpr double pi = juce::MathConstants<double>::pi;
enum Type { kick, snare, clap, hat, open, rim, perc, shaker, tom, bell, cymbal, numTypes };
inline const char* const typeId[]   = { "kick","snare","clap","hat","open","rim","perc","shaker","tom","bell","cymbal" };
inline const char* const typeName[] = { "Kick","Snare","Clap","HiHat","OpenHat","Rim","Perc","Shaker","Tom","Bell","Becken" };
constexpr int typeNote[]  = { 36,38,39,42,46,37,63,70,45,56,49 };
constexpr int typeCount[] = { 50,45,30,50,30,25,45,25,35,20,15 };
inline int typeFrom (const juce::String& s) { for (int i = 0; i < numTypes; ++i) if (s == typeId[i]) return i; return perc; }

// mulberry32, identisch zur JS-Fassung
struct Rng
{
    uint32_t s;
    explicit Rng (uint32_t seed) : s (seed) {}
    double operator()()
    {
        s += 0x6D2B79F5u; uint32_t t = (s ^ (s >> 15)) * (1u | s);
        t = (t + (t ^ (t >> 7)) * (61u | t)) ^ t;
        return (t ^ (t >> 14)) / 4294967296.0;
    }
};

using Buf = std::vector<float>;
struct Smp { Buf d; };
using SP = std::shared_ptr<const Smp>;

//==============================================================================
namespace synth
{
inline void filt (Buf& a, char type, double f, double q = 0.7)
{
    const double w = 2 * pi * std::min (f, SR * .45) / SR, c = std::cos (w), al = std::sin (w) / 2 / q;
    double b0, b1, b2;
    if (type == 'l')      { b1 = 1 - c;  b0 = b2 = b1 / 2; }
    else if (type == 'h') { b1 = -1 - c; b0 = b2 = (1 + c) / 2; }
    else                  { b0 = al; b1 = 0; b2 = -al; }
    const double n = 1 + al, a1 = -2 * c / n, a2 = (1 - al) / n; b0 /= n; b1 /= n; b2 /= n;
    double x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (auto& v : a) { const double x = v, y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; v = (float) y; }
}

inline Buf level (Buf a) // lautestes 20-ms-Fenster auf festen RMS, Spitze begrenzt
{
    double pk = 1e-9, m = 1e-9; const size_t w = 882;
    for (size_t i = 0; i < a.size(); i += w / 2)
    {
        double s = 0; for (size_t j = i; j < std::min (a.size(), i + w); ++j) { s += (double) a[j] * a[j]; pk = std::max (pk, (double) std::abs (a[j])); }
        m = std::max (m, s / (double) w);
    }
    const double g = std::min (.3 / std::sqrt (m), .95 / pk); for (auto& v : a) v = (float) (v * g);
    return a;
}

struct Kick { double f0 = 220, f1 = 50, sweep = .03, dec = .3, click = .3, drive = 1; };
inline Buf kickSynth (const Kick& k)
{
    const int n = (int) std::floor (SR * std::min (2.5, k.dec * 4 + .03)); Buf o ((size_t) n); Rng r (7); double ph = 0;
    for (int i = 0; i < n; ++i)
    {
        const double t = i / SR; ph += 2 * pi * (k.f1 + (k.f0 - k.f1) * std::exp (-t / k.sweep)) / SR;
        double s = std::sin (ph) * std::exp (-t / k.dec); s = std::tanh (s * k.drive) / std::tanh (k.drive);
        s += k.click * (r() * 2 - 1) * std::exp (-t / .0025) * .8; o[(size_t) i] = (float) (s * std::min (1.0, (n - i) / 400.0));
    }
    return level (std::move (o));
}

inline Buf make (int type, Rng r)
{
    auto R = [&] (double a, double b) { return a + (b - a) * r(); };
    auto L = [&] (double a, double b) { return a * std::pow (b / a, r()); };
    auto N = [] (double d) { return Buf ((size_t) std::floor (SR * d)); };
    auto noise = [&] (double d, double dec, double at = 0) { Buf a = N (d); for (size_t i = 0; i < a.size(); ++i) { const double t = (double) i / SR; a[i] = (float) ((r() * 2 - 1) * std::exp (-t / dec) * (at > 0 ? std::min (1.0, t / at) : 1.0)); } return a; };
    auto sq = [] (double x) { return std::fmod (x, 1.0) < .5 ? 1.0 : -1.0; };
    auto metal = [&] (double d, double dec, double base) { Buf a = N (d); const double m[] = { 2, 3.01, 4.16, 5.43, 6.79, 8.21 }; for (size_t i = 0; i < a.size(); ++i) { const double t = (double) i / SR; double s = 0; for (double x : m) s += sq (t * (x * base)); a[i] = (float) (s / 6 * std::exp (-t / dec)); } return a; };
    auto mix = [] (Buf& a, const Buf& b, double g) { for (size_t i = 0; i < std::min (a.size(), b.size()); ++i) a[i] = (float) (a[i] + b[i] * g); };
    Buf o;
    // Zufallswerte immer einzeln ziehen: die Reihenfolge muss der JS-Fassung entsprechen
    switch (type)
    {
        case kick: { Kick k; k.f0 = L (90, 600); k.f1 = L (40, 68); k.sweep = L (.008, .07); k.dec = L (.07, .5); k.click = R (0, .7); k.drive = r() < .35 ? R (2, 6) : R (1, 1.8); return kickSynth (k); }
        case tom:  { Kick k; k.f0 = L (150, 420); k.f1 = L (80, 210); k.sweep = L (.02, .09); k.dec = L (.09, .35); k.click = R (0, .25); k.drive = R (1, 2); return kickSynth (k); }
        case snare: { const double dec = L (.05, .22), f = L (150, 290), td = L (.03, .12), bal = R (.5, 1.4); o = noise (dec * 5, dec); filt (o, 'h', L (500, 2500));
            for (size_t i = 0; i < o.size(); ++i) { const double t = (double) i / SR; o[i] = (float) (o[i] * bal + (std::sin (2 * pi * f * t * (1 + .3 * std::exp (-t / .01))) + .5 * std::sin (2 * pi * f * 1.78 * t)) * std::exp (-t / td) * .7); } break; }
        case clap: { const double dec = L (.05, .25), g = R (.008, .014); const int k = 3 + (int) std::floor (r() * 2); o = N (dec * 4 + .06);
            for (size_t i = 0; i < o.size(); ++i) { const double t = (double) i / SR; double e = 0; for (int j = 0; j < k; ++j) if (t >= j * g) e = std::max (e, std::exp (-(t - j * g) / (j == k - 1 ? dec : .004))); o[i] = (float) ((r() * 2 - 1) * e); }
            const double f = L (900, 2200), q = R (.8, 2); filt (o, 'b', f, q); filt (o, 'h', 500); break; }
        case hat:  { const double d = L (.012, .05), b = L (250, 900); o = metal (d * 6, d, b); const Buf n = noise (d * 6, d); mix (o, n, R (.2, 1.4)); filt (o, 'h', L (5000, 9500)); break; }
        case open: { const double d = L (.1, .32), b = L (250, 800);  o = metal (d * 4, d, b); const Buf n = noise (d * 4, d); mix (o, n, R (.2, 1));   filt (o, 'h', L (5000, 8500)); break; }
        case cymbal: { const double d = L (.35, .8), b = L (180, 480); o = metal (d * 3, d, b); const Buf n = noise (d * 3, d * .7); mix (o, n, R (.4, 1.2)); filt (o, 'h', L (2500, 5000)); break; }
        case shaker: { const double d = L (.02, .06), at = L (.006, .03); o = noise (d * 6, d, at); const double f = L (4500, 9500), q = R (.7, 2); filt (o, 'b', f, q); break; }
        case rim: { const double d = L (.006, .02), f = L (400, 1300), g = f * R (1.5, 3.2); o = N (.12); for (size_t i = 0; i < o.size(); ++i) { const double t = (double) i / SR; o[i] = (float) ((std::sin (2 * pi * f * t) + .7 * std::sin (2 * pi * g * t)) * std::exp (-t / d) + (r() * 2 - 1) * .5 * std::exp (-t / .002)); } break; }
        case perc: { const double d = L (.03, .18), f = L (180, 1100), m = R (.5, 3.7), x = r() < .5 ? R (0, .4) : R (1, 4), b = R (0, .5); o = N (d * 5);
            for (size_t i = 0; i < o.size(); ++i) { const double t = (double) i / SR, e = std::exp (-t / d); o[i] = (float) (std::sin (2 * pi * f * (t - b * .02 * std::exp (-t / .02)) + x * e * std::sin (2 * pi * f * m * t)) * e + (r() * 2 - 1) * .3 * std::exp (-t / .003)); } break; }
        case bell: { const double d = L (.05, .3), f = L (400, 1000), q = R (1.4, 1.6); o = N (d * 5); for (size_t i = 0; i < o.size(); ++i) { const double t = (double) i / SR; o[i] = (float) ((sq (t * f) + sq (t * f * q)) * std::exp (-t / d)); } filt (o, 'b', f * 2, 1.2); break; }
        default: break;
    }
    if (r() < .22) { const double q = std::pow (2.0, R (4, 7)); const size_t h = 1 + (size_t) std::floor (R (1, 5)); for (size_t i = 0; i < o.size(); ++i) o[i] = i % h ? o[i - i % h] : (float) (std::floor (o[i] * q + .5) / q); }
    const size_t n = o.size(); for (size_t i = 0; i < 200 && i < n; ++i) o[n - 1 - i] = (float) (o[n - 1 - i] * (i / 200.0));
    return level (std::move (o));
}
} // namespace synth

//==============================================================================
struct Step { bool on = false; float v = .85f, c = 1, n = 0, a = 0; int r = 1, p = 0, w = 0; };
struct Lane { int len = 0; std::array<Step, 64> st; };
struct Pattern { int bars = 2; std::vector<Lane> ln; int len() const { return bars * 16; } int laneLen (size_t l) const { return ln[l].len > 0 ? ln[l].len : len(); } };
struct Pad { int type = perc; SP a, b; bool m = false, so = false; float vol = 0, pan = 0, pitch = 0, att = 0, dec = 1, punch = 0, drive = 0, crush = 0, hp = 20, cut = 20000, res = .7f, rev = 0, dly = 0, duck = 0, mix2 = .7f, start = 0; int choke = 0, out = 0; };
struct Section { int bars = 4, pat = 0, fill = 0; bool build = false; std::vector<bool> mute; };
struct State
{
    double bpm = 120, swing = 0; int cur = 0;
    std::vector<Pad> pads; std::vector<Pattern> pats; std::vector<Section> song;
    std::vector<std::pair<int, int>> bars; // Takt -> (Block, Takt im Block)
    float mVol = 0, mTone = 0, mDrive = 0, mComp = 0, mFb = .4f;
};
using StateP = std::shared_ptr<const State>;

// Automatisierbare Versätze aus dem Host (neutral = 0)
struct Mod { std::array<float, maxPads> vol {}, pan {}, pitch {}, filt {}, rev {}, dly {}, mute {}; float mVol = 0, mFilt = 0; };

struct Hit { int l; double o; float v, p, a; };
using Hits = std::vector<Hit>;

inline bool whenOk (int w, int c)
{
    static constexpr int X[] = { 0,1,2,1,2,3,1,2,3,4 }, Y[] = { 1,2,2,3,3,3,4,4,4,4 };
    if (w <= 0) return true; if (w >= 10) return c > 0; return c % Y[w] == X[w] - 1;
}

template <class Rnd> void hits (const State& S, int pi, int abs, const Section* sec, Rnd&& rnd, Hits& out, const Mod* mod = nullptr)
{
    out.clear(); if (! juce::isPositiveAndBelow (pi, (int) S.pats.size())) return;
    const auto& P = S.pats[(size_t) pi]; bool solo = false; for (auto& p : S.pads) solo = solo || p.so;
    const double sw = abs % 2 ? S.swing / 200 : 0; const int bar = sec ? abs / 16 : 0;
    const bool fill = sec && sec->fill && bar == sec->bars - 1 && abs % 16 >= (sec->fill == 2 ? 8 : 12);
    int roll = -1; for (int t : { (int) snare, (int) clap }) for (size_t i = 0; i < S.pads.size() && roll < 0; ++i) if (S.pads[i].type == t) roll = (int) i;
    for (size_t li = 0; li < std::min (P.ln.size(), S.pads.size()); ++li)
    {
        const int l = (int) li; const auto& pad = S.pads[li];
        if (pad.m || (solo && ! pad.so) || (mod && mod->mute[li] > .5f)) continue;
        if (sec && li < sec->mute.size() && sec->mute[li] && ! (l == roll && (fill || sec->build))) continue;
        if (l == roll && sec && sec->build)
        {
            const double x = abs / (sec->bars * 16.0); const int g = std::min (3, (int) (x * 4)), ev = g == 0 ? 4 : g == 1 ? 2 : 1;
            if (abs % ev == 0) { const int n = g == 3 ? 2 : 1; for (int k = 0; k < n; ++k) out.push_back ({ l, (double) k / n, (float) (.35 + .6 * x), (float) (x * 5), 0 }); }
            continue;
        }
        if (fill)
        {
            if (l == roll) { const int k = abs % 4; out.push_back ({ l, 0, .5f + (float) k * .15f, 0, 0 }); if (k == 3) out.push_back ({ l, .5, .9f, 0, 0 }); }
            if (l == roll || pad.type == hat || pad.type == open) continue;
        }
        const int n = std::max (1, P.laneLen (li)); const auto& s = P.ln[li].st[(size_t) (abs % n)];
        if (! s.on || ! whenOk (s.w, abs / n) || (s.c < 1 && rnd() > s.c)) continue;
        for (int k = 0; k < s.r; ++k) out.push_back ({ l, sw + s.n + (double) k / s.r, s.r > 1 ? s.v * (.7f + .3f * (float) (k + 1) / (float) s.r) : s.v, (float) s.p, s.a });
    }
}

//==============================================================================
struct Biquad
{
    float b0 = 1, b1 = 0, b2 = 0, a1 = 0, a2 = 0, z[2][2] {};
    void set (double B0, double B1, double B2, double A0, double A1, double A2) { b0 = (float) (B0 / A0); b1 = (float) (B1 / A0); b2 = (float) (B2 / A0); a1 = (float) (A1 / A0); a2 = (float) (A2 / A0); }
    void lp (double f, double q, double sr) { const double w = 2 * pi * std::min (f, sr * .49) / sr, c = std::cos (w), al = std::sin (w) / (2 * q); set ((1 - c) / 2, 1 - c, (1 - c) / 2, 1 + al, -2 * c, 1 - al); }
    void hp (double f, double q, double sr) { const double w = 2 * pi * std::min (f, sr * .49) / sr, c = std::cos (w), al = std::sin (w) / (2 * q); set ((1 + c) / 2, -1 - c, (1 + c) / 2, 1 + al, -2 * c, 1 - al); }
    void bp (double f, double q, double sr) { const double w = 2 * pi * f / sr, c = std::cos (w), al = std::sin (w) / (2 * q); set (al, 0, -al, 1 + al, -2 * c, 1 - al); }
    void shelf (bool high, double f, double dB, double sr)
    {
        const double A = std::pow (10, dB / 40), w = 2 * pi * f / sr, c = std::cos (w), al = std::sin (w) / 2 * std::sqrt (2.0), k = 2 * std::sqrt (A) * al, h = high ? -1 : 1;
        set (A * ((A + 1) - h * (A - 1) * c + k), h * 2 * A * ((A - 1) - h * (A + 1) * c), A * ((A + 1) - h * (A - 1) * c - k), (A + 1) + h * (A - 1) * c + k, -h * 2 * ((A - 1) + h * (A + 1) * c), (A + 1) + h * (A - 1) * c - k);
    }
    float run (int ch, float x) { auto& s = z[ch]; const float y = b0 * x + s[0]; s[0] = b1 * x - a1 * y + s[1]; s[1] = b2 * x - a2 * y; return y; }
    void reset() { z[0][0] = z[0][1] = z[1][0] = z[1][1] = 0; }
};

struct Shaper // Sättigung und Bitcrush in einer Kennlinie, wie im Prototyp
{
    float k = 1, g = 1, q = 0; bool dr = false;
    void set (float drive, float crush) { dr = drive > .0005f; k = 1 + drive * drive * 24; g = 1 / std::tanh (k) * (1 - drive * .45f); q = crush > .0005f ? std::pow (2.0f, 8 - crush * 6.5f) : 0; }
    bool active() const { return dr || q > 0; }
    float operator() (float x) const { if (dr) x = std::tanh (k * x) * g; if (q > 0) x = std::round (juce::jlimit (-1.0f, 1.0f, x) * q) / q; return x; }
};

class Engine
{
public:
    static constexpr int look = 64, chunk = 64;
    static int latency() { return look - 1; }
    // Ereignisse für die Oberfläche
    std::function<void (int lane, float vel, int offset)> onHit;                    // hörbarer Sequencer-Schlag
    std::function<void (int abs, int pat, int block, double pos)> onStep;
    double bpmOverride = 0; int patOverride = -1;
    double tempo (const State& S) const { return bpmOverride > 0 ? bpmOverride : S.bpm; }
    int current (const State& S) const { return patOverride >= 0 ? patOverride : S.cur; }
    int stem = -1; // >= 0: nur diese Spur, ohne Master

    void prepare (double rate, int maxBlock)
    {
        sr = rate; block = std::max (chunk, maxBlock);
        for (auto& c : ch) { c.os = std::make_unique<juce::dsp::Oversampling<float>> (2, 1, juce::dsp::Oversampling<float>::filterHalfBandPolyphaseIIR, true); c.os->initProcessing (chunk); c.hpf.reset(); c.lpf.reset(); c.duckT = 1e9; c.first = true; }
        for (auto* b : { &sum, &rin, &din }) b->setSize (2, block);
        dl.assign (2, std::vector<float> ((size_t) (sr * 2.1) + 1, 0.0f)); dw = 0;
        // Hall: gleiche Impulsantwort und Normierung wie im Prototyp
        juce::AudioBuffer<float> ir (2, (int) (SR * 1.8)); Rng r (3); const int n = ir.getNumSamples(); double e = 0;
        for (int c = 0; c < 2; ++c) { double y = 0; for (int i = 0; i < n; ++i) { const double t = (double) i / n; y += (r() * 2 - 1 - y) * (.75 - .6 * t); const double v = y * std::pow (1 - t, 3.2) * .5; ir.setSample (c, i, (float) v); e += v * v; } }
        ir.applyGain ((float) (.00125 / std::sqrt (e / (2.0 * n)) * 1.0));
        conv = std::make_unique<juce::dsp::Convolution>();
        conv->loadImpulseResponse (std::move (ir), SR, juce::dsp::Convolution::Stereo::yes, juce::dsp::Convolution::Trim::no, juce::dsp::Convolution::Normalise::no);
        conv->prepare ({ sr, (juce::uint32) block, 2 });
        rhp.hp (180, .7, sr); dbp.bp (1400, .4, sr); rhp.reset(); dbp.reset(); lo.reset(); hi.reset(); mlp.reset(); mhp.reset();
        for (auto& v : voices) v.live = false;
        for (auto& l : lim) std::fill (std::begin (l), std::end (l), 0.0f);
        std::fill (std::begin (need), std::end (need), 1.0f); std::fill (std::begin (sm), std::end (sm), 1.0f); smSum = look; gHold = 1; cEnv = 0; lw = 0; outG = -1;
        queue.reserve (512); tmp.reserve (256); pend.reserve (512); queue.clear(); running = false;
    }

    void trigger (const State& S, const Hit& h, int offset, const Mod& mod)
    {
        if (! juce::isPositiveAndBelow (h.l, (int) S.pads.size())) return;
        const auto& d = S.pads[(size_t) h.l];
        if (d.type == kick) for (size_t i = 0; i < S.pads.size(); ++i) if (S.pads[i].duck > 0 && (int) i != h.l) { ch[i].duckT = -offset; ch[i].duckLen = 60 / tempo (S) * .7 * sr; }
        if (stem >= 0 && h.l != stem) return;
        if (! d.a && ! d.b) return;
        Voice* v = &voices[0]; for (auto& x : voices) { if (! x.live) { v = &x; break; } if (x.age < v->age) v = &x; }
        if (d.choke > 0) for (auto& x : voices) if (x.live && x.choke == d.choke && x.chokeAt < 0 && &x != v) x.chokeAt = offset;
        *v = Voice(); v->live = true; v->age = ++age; v->l = h.l; v->choke = d.choke; v->wait = offset; v->s[0] = d.a; v->s[1] = d.b; v->mix = d.mix2;
        const double q = std::pow (2.0, (d.pitch + h.p + mod.pitch[(size_t) h.l]) / 12) ; v->inc = q * SR / sr;
        double dur = 0; for (int i = 0; i < 2; ++i) if (v->s[i]) { const double n = (double) v->s[i]->d.size(); v->pos[i] = d.start * n * .8; dur = std::max (dur, (n - v->pos[i]) / SR / q); }
        const float a = std::pow (juce::jlimit (0.0f, 1.0f, h.v), 1.6f); v->vel = a; v->at = std::max (.0005, (double) d.att); v->pk = a * (1 + d.punch * 1.6f); v->punch = d.punch > 0;
        v->decT = 1e9; if (d.dec < 1) { const double len = std::max (.02, dur * std::pow ((double) d.dec, 1.6)); v->decT = v->at + len * .35 + (d.punch > 0 ? .02 : 0); v->decC = std::exp (-1 / (len * .22 * sr)); }
        const float an = (h.a + 1) * juce::MathConstants<float>::pi / 4; v->gl = std::cos (an); v->gr = std::sin (an);
    }
    void audition (SP s, float gain) { auto& v = voices[0]; v = Voice(); v.live = true; v.age = ++age; v.l = -1; v.s[0] = std::move (s); v.inc = SR / sr; v.vel = v.pk = gain; v.at = .0005; v.decT = 1e9; v.gl = v.gr = .7071f; }
    void click (bool accent, int offset) { clk = accent ? 1400 : 900; clkT = -offset; }
    void stopVoices() { queue.clear(); running = false; }

    // pos: Position in 16teln am Blockanfang; perSample: 16tel pro Sample
    template <class Rnd> void process (const State& S, const Mod& mod, float* const* main, float* const* const* aux, int n, bool run, bool song, double pos, double perSample, Rnd&& rnd)
    {
        jassert (n <= block);
        for (auto* b : { &sum, &rin, &din }) b->clear (0, n);
        if (aux) for (int a = 0; a < numAux; ++a) if (aux[a]) for (int c = 0; c < 2; ++c) juce::FloatVectorOperations::clear (aux[a][c], n);
        if (run)
        {
            if (! running || std::abs (pos - expect) > .02) { queue.clear(); next = (int) std::ceil (pos - 1e-6); lastStep = (int) std::ceil (pos - 1e-6) - 1; }
            const double end = pos + n * perSample; expect = end;
            while (next - .5 <= end)
            {
                if (next >= 0)
                {
                    int abs = next, pi = current (S); const Section* sec = nullptr; resolve (S, song, abs, pi, sec);
                    hits (S, pi, abs, sec, rnd, tmp, &mod);
                    for (auto& h : tmp) if (queue.size() < 512) queue.push_back ({ std::max (next + h.o, pos), h });
                }
                ++next;
            }
            for (size_t i = 0; i < queue.size();)
            {
                if (queue[i].at < end) { const int off = juce::jlimit (0, n - 1, (int) ((queue[i].at - pos) / perSample)); pend.push_back ({ off, queue[i].h }); if (onHit) onHit (queue[i].h.l, queue[i].h.v, off); queue[i] = queue.back(); queue.pop_back(); }
                else ++i;
            }
            std::sort (pend.begin(), pend.end(), [] (auto& a, auto& b) { return a.first < b.first; });
            while (lastStep + 1 < end) { ++lastStep; if (onStep && lastStep >= 0) { int abs = lastStep, pi = current (S); const Section* sec = nullptr; const int bi = resolve (S, song, abs, pi, sec); onStep (abs, pi, bi, lastStep); } }
        }
        else if (running) queue.clear();
        running = run;
        size_t pi = 0;
        for (int o = 0; o < n; o += chunk)
        {
            const int m = std::min (chunk, n - o);
            for (; pi < pend.size() && pend[pi].first < o + m; ++pi) trigger (S, pend[pi].second, std::max (0, pend[pi].first - o), mod);
            pads (S, mod, aux, o, m);
        }
        pend.clear();
        effects (S, n);
        if (aux) for (int a = 0; a < numAux; ++a) if (aux[a]) for (int i = 0; i < n; ++i) { const int k = (adw + i) % (look - 1); for (int c = 0; c < 2; ++c) std::swap (adl[a][c][k], aux[a][c][i]); }
        adw = (adw + n) % (look - 1);
        if (stem >= 0) { for (int c = 0; c < 2; ++c) juce::FloatVectorOperations::copy (main[c], sum.getReadPointer (c), n); return; }
        master (S, mod, main, n);
        if (clk > 0) for (int i = 0; i < n; ++i) { if (clkT >= 0) { const float x = (float) (.3 * std::sin (2 * pi_ * clk * clkT / sr) * std::exp (-clkT / sr / .012)); main[0][i] += x; main[1][i] += x; } if (++clkT > sr * .08) { clk = 0; break; } }
    }
    void addPending (int offset, Hit h) { if (pend.size() < 256) pend.push_back ({ offset, h }); }

private:
    static constexpr double pi_ = pi;
    int resolve (const State& S, bool song, int& abs, int& pat, const Section*& sec) const
    {
        if (! song || S.bars.empty()) return -1;
        const int bar = (abs / 16) % (int) S.bars.size(); const auto b = S.bars[(size_t) bar]; sec = &S.song[(size_t) b.first]; pat = sec->pat; abs = b.second * 16 + abs % 16; return b.first;
    }
    struct Voice { bool live = false, punch = false; uint64_t age = 0; int l = 0, choke = 0, wait = 0, chokeAt = -1; SP s[2]; double pos[2] {}, inc = 1, t = 0, at = 0, decT = 1e9, decC = 1; float mix = 1, vel = 1, pk = 1, gl = 1, gr = 1; double env = 0, rel = 1; };
    struct Chan { std::unique_ptr<juce::dsp::Oversampling<float>> os; Biquad hpf, lpf; Shaper sh; float hpF = 20, lpF = 20000, gL = 0, gR = 0, rv = 0, dl = 0; double duckT = 1e9, duckLen = 1; bool first = true; };
    static float interp (const Buf& d, double p) { const auto i = (int64_t) p; const float f = (float) (p - (double) i); const auto n = (int64_t) d.size(); auto g = [&] (int64_t k) { return k >= 0 && k < n ? d[(size_t) k] : 0.0f; }; const float y0 = g (i - 1), y1 = g (i), y2 = g (i + 1), y3 = g (i + 2), c1 = .5f * (y2 - y0), c2 = y0 - 2.5f * y1 + 2 * y2 - .5f * y3, c3 = .5f * (y3 - y0) + 1.5f * (y1 - y2); return ((c3 * f + c2) * f + c1) * f + y1; }

    void render (Voice& v, float* L, float* R, int m)
    {
        const double k12 = std::exp (-1 / (.012 * sr)), k6 = std::exp (-1 / (.006 * sr)); int i = 0;
        for (; i < m && v.wait > 0; ++i) --v.wait;
        for (; i < m; ++i)
        {
            if (v.t < v.at) v.env = v.pk * v.t / v.at;
            else if (v.t < v.decT) v.env = v.punch ? v.vel + (v.env - v.vel) * k12 : v.pk;
            else v.env *= v.decC;
            if (v.chokeAt >= 0 && i >= v.chokeAt) v.rel *= k6;
            float x = 0; bool any = false;
            for (int j = 0; j < 2; ++j) if (v.s[j] && v.pos[j] < (double) v.s[j]->d.size()) { x += interp (v.s[j]->d, v.pos[j]) * (j ? v.mix : 1.0f); v.pos[j] += v.inc; any = true; }
            x *= (float) (v.env * v.rel); L[i] += x * v.gl; R[i] += x * v.gr; v.t += 1 / sr;
            if (! any || (v.t > v.at && v.env * v.rel < 1e-5)) { v.live = false; break; }
        }
        if (v.chokeAt >= 0) v.chokeAt = std::max (0, v.chokeAt - m);
    }

    void pads (const State& S, const Mod& mod, float* const* const* aux, int o, int m)
    {
        float bl[2][chunk];
        for (size_t p = 0; p < S.pads.size() && p < (size_t) maxPads; ++p)
        {
            auto& c = ch[p]; const auto& d = S.pads[p]; std::memset (bl, 0, sizeof bl);
            for (auto& v : voices) if (v.live && v.l == (int) p) render (v, bl[0], bl[1], m);
            c.sh.set (d.drive, d.crush);
            if (c.sh.active())
            {
                float* q[] = { bl[0], bl[1] }; juce::dsp::AudioBlock<float> b (q, 2, (size_t) m); auto up = c.os->processSamplesUp (b);
                for (size_t k = 0; k < 2; ++k) { auto* x = up.getChannelPointer (k); for (size_t i = 0; i < up.getNumSamples(); ++i) x[i] = c.sh (x[i]); }
                c.os->processSamplesDown (b);
            }
            const float f = mod.filt[p]; const float hpT = std::max (d.hp, f > 0 ? 20 * std::pow (400.0f, f) : 20.0f), lpT = std::min (d.cut, f < 0 ? 20000 * std::pow (.0075f, -f) : 20000.0f);
            const float sl = c.first ? 1.0f : .25f; c.hpF *= std::pow (hpT / c.hpF, sl); c.lpF *= std::pow (lpT / c.lpF, sl);
            const bool H = c.hpF > 20.5f, Lp = c.lpF < 19500; if (H) c.hpf.hp (c.hpF, 1.122, sr); if (Lp) c.lpf.lp (c.lpF, std::max (.5f, d.res), sr);
            const float g = d.vol <= -48 ? 0 : juce::Decibels::decibelsToGain (d.vol + mod.vol[p], -80.0f), an = (juce::jlimit (-1.0f, 1.0f, d.pan + mod.pan[p]) + 1) * juce::MathConstants<float>::pi / 4;
            const float tl = g * std::cos (an) * 1.41421356f, tr = g * std::sin (an) * 1.41421356f, trv = juce::jlimit (0.0f, 1.0f, d.rev + mod.rev[p]), tdl = juce::jlimit (0.0f, 1.0f, d.dly + mod.dly[p]);
            if (c.first) { c.gL = tl; c.gR = tr; c.rv = trv; c.dl = tdl; c.first = false; }
            const float s = (float) (1 - std::exp (-1 / (.004 * sr)));
            float* out[2] = { sum.getWritePointer (0, o), sum.getWritePointer (1, o) }; if (aux && d.out > 0 && d.out <= numAux && aux[d.out - 1]) { out[0] = aux[d.out - 1][0] + o; out[1] = aux[d.out - 1][1] + o; }
            float *r0 = rin.getWritePointer (0, o), *r1 = rin.getWritePointer (1, o), *d0 = din.getWritePointer (0, o), *d1 = din.getWritePointer (1, o);
            const double at = .004 * sr;
            for (int i = 0; i < m; ++i)
            {
                float x = bl[0][i], y = bl[1][i]; if (H) { x = c.hpf.run (0, x); y = c.hpf.run (1, y); } if (Lp) { x = c.lpf.run (0, x); y = c.lpf.run (1, y); }
                c.gL += (tl - c.gL) * s; c.gR += (tr - c.gR) * s; c.rv += (trv - c.rv) * s; c.dl += (tdl - c.dl) * s;
                float dk = 1; if (c.duckT < c.duckLen) { if (c.duckT >= 0) dk = c.duckT < at ? 1 - d.duck * (float) (c.duckT / at) : 1 - d.duck * (float) (1 - (c.duckT - at) / (c.duckLen - at)); c.duckT += 1; }
                x *= c.gL * dk; y *= c.gR * dk; out[0][i] += x; out[1][i] += y; r0[i] += x * c.rv; r1[i] += y * c.rv; d0[i] += x * c.dl; d1[i] += y * c.dl;
            }
        }
        for (auto& v : voices) if (v.live && v.l < 0) render (v, sum.getWritePointer (0, o), sum.getWritePointer (1, o), m);
    }

    void effects (const State& S, int n)
    {
        for (int c = 0; c < 2; ++c) { auto* x = rin.getWritePointer (c); for (int i = 0; i < n; ++i) x[i] = rhp.run (c, x[i]); }
        juce::dsp::AudioBlock<float> b (rin.getArrayOfWritePointers(), 2, (size_t) n); conv->process (juce::dsp::ProcessContextReplacing<float> (b));
        const size_t N = dl[0].size(); const auto D = (size_t) juce::jlimit (1.0, (double) N - 1, 60 / tempo (S) / 4 * 3 * sr);
        for (int i = 0; i < n; ++i) { const size_t r = (dw + N - D) % N; for (int c = 0; c < 2; ++c) { const float w = dbp.run (c, dl[(size_t) c][r]); dl[(size_t) c][dw] = din.getSample (c, i) + w * S.mFb; sum.addSample (c, i, w + rin.getSample (c, i)); } dw = (dw + 1) % N; }
    }

    void master (const State& S, const Mod& mod, float* const* out, int n)
    {
        lo.shelf (false, 160, -S.mTone * 7, sr); hi.shelf (true, 4500, S.mTone * 7, sr); ms.set (S.mDrive * .6f, 0);
        const float f = mod.mFilt; const bool L = f < -.01f, H = f > .01f; if (L) mlp.lp (20000 * std::pow (.004f, -f), 1.1, sr); if (H) mhp.hp (20 * std::pow (300.0f, f), 1.1, sr);
        const float thr = -28 * S.mComp, mk = juce::Decibels::decibelsToGain (-thr * .4f), aC = (float) std::exp (-1 / (.012 * sr)), rC = (float) std::exp (-1 / (.16 * sr)), rel = (float) (1 - std::exp (-1 / (.07 * sr))), ceil = juce::Decibels::decibelsToGain (-1.0f);
        const float tg = juce::Decibels::decibelsToGain (S.mVol + mod.mVol, -60.0f); if (outG < 0) outG = tg;
        const auto *a = sum.getReadPointer (0), *b = sum.getReadPointer (1);
        for (int i = 0; i < n; ++i)
        {
            float x[2] = { a[i], b[i] }; for (int c = 0; c < 2; ++c) { x[c] = hi.run (c, lo.run (c, x[c])); if (L) x[c] = mlp.run (c, x[c]); if (H) x[c] = mhp.run (c, x[c]); if (ms.active()) x[c] = ms (x[c]); }
            const float lv = juce::Decibels::gainToDecibels (std::max (std::abs (x[0]), std::abs (x[1])), -90.0f), ov = lv - thr, gr = thr > -.1f ? 0 : ov <= -4 ? 0 : ov >= 4 ? ov * .6667f : .6667f * (ov + 4) * (ov + 4) / 16;
            cEnv = gr + (cEnv - gr) * (gr > cEnv ? aC : rC); outG += (tg - outG) * .002f;
            const float g = (cEnv > .001f ? juce::Decibels::decibelsToGain (-cEnv) : 1.0f) * mk * outG; x[0] *= g; x[1] *= g;
            // Limiter: 64 Samples Vorausschau, gleitendes Minimum + Mittelwert, daher kein Überschwingen
            need[lw] = std::min (1.0f, ceil / std::max (1e-6f, std::max (std::abs (x[0]), std::abs (x[1])))); float mn = 1; for (float q : need) mn = std::min (mn, q);
            gHold = std::min (mn, gHold + (1 - gHold) * rel); smSum += gHold - sm[lw]; sm[lw] = gHold; lim[0][lw] = x[0]; lim[1][lw] = x[1];
            lw = (lw + 1) % look; const float q = std::min (1.0f, (float) (smSum / look)); out[0][i] = juce::jlimit (-ceil, ceil, lim[0][lw] * q); out[1][i] = juce::jlimit (-ceil, ceil, lim[1][lw] * q);
        }
    }

    double sr = SR; int block = 0; std::array<Voice, 48> voices; std::array<Chan, maxPads> ch; juce::AudioBuffer<float> sum, rin, din; std::unique_ptr<juce::dsp::Convolution> conv;
    std::vector<std::vector<float>> dl; size_t dw = 0; Biquad rhp, dbp, lo, hi, mlp, mhp; Shaper ms; float cEnv = 0, gHold = 1, outG = -1, need[look], sm[look], lim[2][look]; double smSum = look; int lw = 0;
    float adl[numAux][2][look] {}; int adw = 0; struct Q { double at; Hit h; }; std::vector<Q> queue; Hits tmp; std::vector<std::pair<int, Hit>> pend; bool running = false; double expect = 0; int next = 0, lastStep = -1; uint64_t age = 0; double clk = 0; int clkT = 0;
};
} // namespace ko

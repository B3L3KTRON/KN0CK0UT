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
struct Pad { int type = perc; SP a, b; bool m = false, so = false; float vol = 0, pan = 0, pitch = 0, att = 0, dec = 1, punch = 0, drive = 0, crush = 0, hp = 20, cut = 20000, res = .7f, rev = 0, dly = 0, duck = 0, mix2 = .7f, start = 0; int choke = 0, out = 0; std::vector<SP> path; int pb = 16; };
struct Section { int bars = 4, pat = 0, fill = 0; bool build = false; std::vector<bool> mute; };
struct ComboHit { int type; double o; float v, p; };
struct Combo { int len = 4; std::vector<ComboHit> h; };
struct State
{
    double bpm = 120, swing = 0; int cur = 0;
    std::vector<Pad> pads; std::vector<Pattern> pats; std::vector<Section> song;
    std::vector<std::pair<int, int>> bars; // Takt -> (Block, Takt im Block)
    float mVol = 0, mTone = 0, mDrive = 0, mComp = 0, mFb = .4f;
    double cond = 0; bool spar = false; int foe = 0; uint32_t sparSeed = 0; std::vector<Combo> combos;
};
using StateP = std::shared_ptr<const State>;

// Automatisierbare Versätze aus dem Host (neutral = 0)
struct Mod { std::array<float, maxPads> vol {}, pan {}, pitch {}, filt {}, rev {}, dly {}, mute {}; float mVol = 0, mFilt = 0; };

struct Hit { int l; double o; float v, p, a; int g = 0; };
enum { boom = -2 }; // Spur des K.O.-Treffers
using Hits = std::vector<Hit>;

inline bool whenOk (int w, int c)
{
    static constexpr int X[] = { 0,1,2,1,2,3,1,2,3,4 }, Y[] = { 1,2,2,3,3,3,4,4,4,4 };
    if (w <= 0) return true; if (w >= 10) return c > 0; return c % Y[w] == X[w] - 1;
}

template <class Rnd> void emit (Hits& out, int l, const Step& s, double sw, Rnd&& rnd, double f, bool isKick)
{
    for (int k = 0; k < s.r; ++k)
    {
        double o = sw + s.n + (double) k / s.r, v = s.r > 1 ? s.v * (.7 + .3 * (k + 1) / s.r) : s.v;
        if (f > 0) { o += (rnd() - .5) * .2 * f * (isKick ? .25 : 1) + (isKick ? 0 : .05 * f); v = juce::jlimit (.05, 1.0, v * (1 + (rnd() - .5) * .8 * f * (isKick ? .4 : 1))); }
        out.push_back ({ l, o, (float) v, (float) s.p, s.a });
    }
}

template <class Rnd> void hits (const State& S, int pi, int abs, const Section* sec, Rnd&& rnd, Hits& out, const Mod* mod = nullptr, double f = 0)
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
        emit (out, l, s, sw, rnd, f, pad.type == kick);
    }
}

//==============================================================================
// Kampf: Kondition, Sparring, Kombos, K.O. (Gewichtsklasse steckt schon in den Pads, siehe Bank.h). Spiegel von ui/engine.js
inline double fatigue (const State& S, int bar) { return S.cond > 0 ? S.cond * (.3 + .7 * std::min (1.0, bar / 32.0)) : 0; }
inline int findPad (const State& S, std::initializer_list<int> ts) { for (int t : ts) for (size_t i = 0; i < S.pads.size(); ++i) if (S.pads[i].type == t && ! S.pads[i].m) return (int) i; return -1; }
inline bool isTime (int t) { return t == hat || t == open || t == shaker || t == cymbal; }
using Answer = std::array<std::array<Step, 16>, maxPads>;

inline void counter (const State& S, int pi, int r0, int k, uint32_t seed, Answer& out)
{
    for (auto& l : out) for (auto& x : l) x = Step(); if (! juce::isPositiveAndBelow (pi, (int) S.pats.size())) return;
    const auto& P = S.pats[(size_t) pi]; Rng r (seed); const int N = (int) std::min (S.pads.size(), P.ln.size()); static const Step none;
    auto at = [&] (int l, int i) -> const Step& { return l < N ? P.ln[(size_t) l].st[(size_t) ((r0 * 16 + i) % std::max (1, P.laneLen ((size_t) l)))] : none; };
    const int K = findPad (S, { kick }), B = findPad (S, { snare, clap }), C = findPad (S, { rim, perc, tom, bell }), D = findPad (S, { perc, tom, bell, rim }), O = findPad (S, { open });
    auto put = [&] (int l, int i, double v, double n = 0, int rr = 1) { if (l < 0) return; Step x; x.on = true; x.v = (float) v; x.n = (float) n; x.r = rr; out[(size_t) l][(size_t) (i % 16)] = x; };
    auto copy = [&] (int l, int i) -> Step& { auto& x = out[(size_t) l][(size_t) i]; x = at (l, i); x.w = 0; return x; };
    auto type = [&] (int l) { return S.pads[(size_t) l].type; };
    bool occ[16] {}; for (int l = 0; l < N; ++l) if (! isTime (type (l))) for (int i = 0; i < 16; ++i) if (at (l, i).on) occ[i] = true;
    double sc[16]; int gap[16]; for (int i = 0; i < 16; ++i) { int d = 8; for (int j = 0; j < 16; ++j) if (occ[j]) d = std::min ({ d, std::abs (i - j), 16 - std::abs (i - j) }); gap[i] = i; sc[i] = i ? d + (i % 2 ? 0 : .2) + r() * .5 : -1; }
    std::sort (gap, gap + 16, [&] (int a, int b) { return sc[a] != sc[b] ? sc[a] > sc[b] : a < b; });
    for (int l = 0; l < N; ++l) for (int i = 0; i < 16; ++i) if (at (l, i).on && isTime (type (l)) && (k != 1 || i % 4 == 2)) copy (l, i);
    if (K >= 0 && k != 1) for (int i = 0; i < 16; ++i) if (at (K, i).on) copy (K, i);
    if (B >= 0) for (int i = 0; i < 16; ++i) if (at (B, i).on && (k != 2 || i % 8 == 4)) { auto& x = copy (B, i); if (k == 1) x.v = 1; }
    if (k == 0) { put (C, gap[0], .75); put (D, gap[1], .6); put (C, gap[2], .45); }
    if (k == 1) { put (K, 0, 1); put (K, gap[0], 1); put (K, gap[1], .9); put (B, 13, .6); put (B, 14, .8); put (B, 15, 1, 0, 2); }
    if (k == 2)
    {
        int n = 0; for (int l = 0; l < N; ++l) if (l != K && ! isTime (type (l))) for (int i = 0; i < 16; ++i) if (at (l, i).on) put (n++ % 2 ? D : C, i + 3, (double) at (l, i).v * .85, .06);
        for (int i = 0; i < 16; ++i) if (B >= 0 && ! out[(size_t) B][(size_t) i].on && r() < .35) put (B, i, .22 + r() * .2);
        for (int i = 2; i < 16; i += 4) if (r() < .6) put (O, i, .6);
    }
    if (K >= 0 && ! out[(size_t) K][0].on) put (K, 0, .95);
}

inline int comboPad (const State& S, int type)
{
    switch (type)
    {
        case kick: return findPad (S, { kick, tom });          case snare: return findPad (S, { snare, clap, rim }); case clap: return findPad (S, { clap, snare, rim });
        case hat: return findPad (S, { hat, shaker, open });   case open: return findPad (S, { open, cymbal, hat }); case rim: return findPad (S, { rim, perc, snare });
        case perc: return findPad (S, { perc, rim, tom });     case shaker: return findPad (S, { shaker, hat });     case tom: return findPad (S, { tom, perc, kick });
        case bell: return findPad (S, { bell, perc, rim });    default: return findPad (S, { cymbal, open });
    }
}

struct Fight { int want = -1, cb = -1, cs = 0, ko = 0, ks = -1; double k = 0; bool quiet = false; }; // Live-Zustand
struct StepInfo { int pi = 0, abs = 0, bi = -1, combo = -1; bool foe = false, quiet = false, drop = false; double f = 0, k = 0; };

template <class Rnd> StepInfo seqStep (const State& S, int n, bool song, Rnd&& rnd, Fight* F, Hits& hs, const Mod* mod = nullptr, int cur = -1)
{
    StepInfo R; R.pi = cur >= 0 ? cur : S.cur; R.abs = n; R.f = fatigue (S, n >> 4); const double sw = n % 2 ? S.swing / 200 : 0;
    auto drop = [&] (auto&& pred) { hs.erase (std::remove_if (hs.begin(), hs.end(), pred), hs.end()); };
    if (song && ! S.bars.empty()) { const auto b = S.bars[(size_t) ((n >> 4) % (int) S.bars.size())]; const auto& e = S.song[(size_t) b.first]; R.pi = e.pat; R.abs = b.second * 16 + n % 16; R.bi = b.first; hits (S, R.pi, R.abs, &e, rnd, hs, mod, R.f); }
    else if (F && S.spar)
    {
        const int b = n >> 4, rd = b >> 1; R.abs = rd * 16 + n % 16;
        if (b & 1)
        {
            R.foe = true; hs.clear(); bool solo = false; for (auto& p : S.pads) solo = solo || p.so; Answer a; counter (S, R.pi, rd, S.foe, S.sparSeed + (uint32_t) rd * 101u, a);
            for (size_t l = 0; l < S.pads.size(); ++l) { const auto& s = a[l][(size_t) (n % 16)]; const auto& p = S.pads[l]; if (s.on && ! p.m && ! (solo && ! p.so) && ! (mod && mod->mute[l] > .5f) && ! (s.c < 1 && rnd() > s.c)) emit (hs, (int) l, s, sw, rnd, R.f, p.type == kick); }
        }
        else hits (S, R.pi, R.abs, nullptr, rnd, hs, mod, R.f);
    }
    else hits (S, R.pi, R.abs, nullptr, rnd, hs, mod, R.f);
    if (F)
    {
        const int b = n % 16;
        if (F->want >= 0 && n % 4 == 0) { F->cb = F->want; F->cs = n; R.combo = F->want; F->want = -1; }
        if (F->cb >= 0)
        {
            const int d = n - F->cs; if (F->cb >= (int) S.combos.size() || d >= S.combos[(size_t) F->cb].len || d < 0) F->cb = -1;
            else { const auto& c = S.combos[(size_t) F->cb]; bool used[maxPads] {}; for (auto& x : c.h) if (const int l = comboPad (S, x.type); l >= 0) used[l] = true; drop ([&] (const Hit& h) { return used[h.l]; });
                for (auto& x : c.h) if ((int) std::floor (x.o) == d) if (const int l = comboPad (S, x.type); l >= 0) hs.push_back ({ l, x.o - d + sw, x.v, x.p, 0 }); }
        }
        if (F->ko && F->ks < 0) F->ks = n;
        if (F->ks >= 0)
        {
            if (F->quiet && b == 0)
            {
                F->ks = -1; F->quiet = false; F->k = 0; if (F->ko == 2) F->ko = 0; R.drop = true;
                if (const int K = findPad (S, { kick }); K >= 0) { drop ([K] (const Hit& h) { return h.l == K; }); hs.push_back ({ K, 0, 1, 0, 0 }); }
                hs.push_back ({ boom, 0, 1, 0, 0 });
            }
            else
            {
                F->k = std::min (1.0, (n - F->ks + 1) / 32.0); if (F->ko == 2 && b >= 12) F->quiet = true;
                if (F->quiet) hs.clear();
                else { const double k = F->k; const int q = std::min (3, (int) (k * 4)), ev = q == 0 ? 4 : q == 1 ? 2 : 1, m = q == 3 ? 2 : 1, l = findPad (S, { snare, clap, rim, perc }); drop ([&] (const Hit& h) { return h.l == l || (k > .5 && S.pads[(size_t) h.l].type == kick); }); if (l >= 0 && n % ev == 0) for (int j = 0; j < m; ++j) hs.push_back ({ l, (double) j / m, (float) (.35 + .6 * k), (float) (7 * k), 0 }); }
            }
        }
        R.k = F->k; R.quiet = F->quiet;
    }
    for (auto& h : hs) h.g = n;
    return R;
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
    std::function<void (int abs, int pat, int block, double pos, double k, bool quiet, bool drop)> onStep;
    std::function<void (int combo, int step)> onCombo;
    bool perform = true;                    // aus beim Export: kein Sparring, keine Kombos, kein K.O.
    std::atomic<int> wantCombo { -1 }; std::atomic<bool> koHeld { false };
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
        queue.reserve (512); tmp.reserve (640); pend.reserve (512); queue.clear(); marks.reserve (40); due.reserve (40); koF.reset(); fightOff(); sK = (float) (1 - std::exp (-1 / (.05 * sr))); sG = (float) (1 - std::exp (-1 / (.003 * sr))); running = false;
    }

    void trigger (const State& S, const Hit& h, int offset, const Mod& mod)
    {
        if (h.l == boom) { hitBoom (offset); return; }
        if (! juce::isPositiveAndBelow (h.l, (int) S.pads.size())) return;
        const auto& d = S.pads[(size_t) h.l];
        if (d.type == kick) for (size_t i = 0; i < S.pads.size(); ++i) if (S.pads[i].duck > 0 && (int) i != h.l) { ch[i].duckT = -offset; ch[i].duckLen = 60 / tempo (S) * .7 * sr; }
        if (stem >= 0 && h.l != stem) return;
        const bool ride = d.path.size() > 1; if (! ride && ! d.a && ! d.b) return;
        Voice* v = &voices[0]; for (auto& x : voices) { if (! x.live) { v = &x; break; } if (x.age < v->age) v = &x; }
        if (d.choke > 0) for (auto& x : voices) if (x.live && x.choke == d.choke && x.chokeAt < 0 && &x != v) x.chokeAt = offset;
        *v = Voice(); v->live = true; v->age = ++age; v->l = h.l; v->choke = d.choke; v->wait = offset; v->s[0] = d.a; v->s[1] = d.b; v->mix = d.mix2;
        if (ride) { const double q = std::fmod (h.g / 16.0 / d.pb, 1.0), x = (1 - std::abs (2 * q - 1)) * (double) (d.path.size() - 1); const auto i = std::min (d.path.size() - 2, (size_t) x); const double m = x - (double) i; v->s[0] = d.path[i]; v->s[1] = d.path[i + 1]; v->first = (float) std::cos (m * pi / 2); v->mix = (float) std::sin (m * pi / 2); }
        const double q = std::pow (2.0, (d.pitch + h.p + mod.pitch[(size_t) h.l]) / 12) ; v->inc = q * SR / sr;
        double dur = 0; for (int i = 0; i < 2; ++i) if (v->s[i]) { const double n = (double) v->s[i]->d.size(); v->pos[i] = d.start * n * .8; dur = std::max (dur, (n - v->pos[i]) / SR / q); }
        const float a = std::pow (juce::jlimit (0.0f, 1.0f, h.v), 1.6f); v->vel = a; v->at = std::max (.0005, (double) d.att); v->pk = a * (1 + d.punch * 1.6f); v->punch = d.punch > 0;
        v->decT = 1e9; if (d.dec < 1) { const double len = std::max (.02, dur * std::pow ((double) d.dec, 1.6)); v->decT = v->at + len * .35 + (d.punch > 0 ? .02 : 0); v->decC = std::exp (-1 / (len * .22 * sr)); }
        const float an = (h.a + 1) * juce::MathConstants<float>::pi / 4; v->gl = std::cos (an); v->gr = std::sin (an);
    }
    void audition (SP s, float gain) { auto& v = voices[0]; v = Voice(); v.live = true; v.age = ++age; v.l = -1; v.s[0] = std::move (s); v.inc = SR / sr; v.vel = v.pk = gain; v.at = .0005; v.decT = 1e9; v.gl = v.gr = .7071f; }
    void click (bool accent, int offset) { clk = accent ? 1400 : 900; clkT = -offset; }
    void fightOff() { fight = Fight(); koWas = koHeld; kHz = 10; kSend = 0; gate = 1; kT = 0; gT = 1; tire = 0; marks.clear(); }
    void stopVoices() { fightOff();  queue.clear(); running = false; }

    // pos: Position in 16teln am Blockanfang; perSample: 16tel pro Sample
    template <class Rnd> void process (const State& S, const Mod& mod, float* const* main, float* const* const* aux, int n, bool run, bool song, double pos, double perSample, Rnd&& rnd)
    {
        jassert (n <= block);
        for (auto* b : { &sum, &rin, &din }) b->clear (0, n);
        if (aux) for (int a = 0; a < numAux; ++a) if (aux[a]) for (int c = 0; c < 2; ++c) juce::FloatVectorOperations::clear (aux[a][c], n);
        if (run)
        {
            if (! running || std::abs (pos - expect) > .02) { queue.clear(); marks.clear(); fight.ks = -1; fight.cb = -1; next = (int) std::ceil (pos - 1e-6); }
            const double end = pos + n * perSample; expect = end;
            while (next - .5 <= end)
            {
                if (next >= 0)
                {
                    if (perform) { const bool held = koHeld; if (held && ! koWas) fight.ko = 1; else if (! held && koWas && fight.ko == 1) fight.ko = 2; koWas = held; if (const int w = wantCombo.exchange (-1); w >= 0) fight.want = w; }
                    const auto info = seqStep (S, next, song, rnd, perform ? &fight : nullptr, tmp, &mod, current (S));
                    for (auto& h : tmp) if (queue.size() < 512) queue.push_back ({ std::max (next + h.o, pos), h });
                    if (marks.size() < 32) marks.push_back ({ std::max ((double) next, pos), info });
                }
                ++next;
            }
            for (size_t i = 0; i < queue.size();)
            {
                if (queue[i].at < end) { const int off = juce::jlimit (0, n - 1, (int) ((queue[i].at - pos) / perSample)); pend.push_back ({ off, queue[i].h }); if (onHit) onHit (queue[i].h.l, queue[i].h.v, off); queue[i] = queue.back(); queue.pop_back(); }
                else ++i;
            }
            std::sort (pend.begin(), pend.end(), [] (auto& a, auto& b) { return a.first < b.first; });
            for (size_t i = 0; i < marks.size();)
            {
                if (marks[i].at >= end) { ++i; continue; } const auto m = marks[i]; marks.erase (marks.begin() + (long) i); if (due.size() < 32) due.push_back ({ juce::jlimit (0, n - 1, (int) ((m.at - pos) / perSample)), m.r });
                if (onStep) onStep (m.r.foe ? -1 : m.r.abs, m.r.pi, m.r.bi, std::ceil (m.at - 1e-6), m.r.k, m.r.quiet, m.r.drop); if (m.r.combo >= 0 && onCombo) onCombo (m.r.combo, (int) std::ceil (m.at - 1e-6));
            }
        }
        else
        {
            if (running) { queue.clear(); fightOff(); }
            if (perform) idle (S, n, perSample);
        }
        running = run;
        size_t pi = 0;
        for (int o = 0; o < n; o += chunk)
        {
            const int m = std::min (chunk, n - o);
            for (; pi < pend.size() && pend[pi].first < o + m; ++pi) trigger (S, pend[pi].second, std::max (0, pend[pi].first - o), mod);
            pads (S, mod, aux, o, m);
        }
        pend.clear();
        for (int i = 0; i < n; ++i) for (int c = 0; c < 2; ++c) rin.addSample (c, i, sum.getSample (c, i) * kSendAt (i, c));
        effects (S, n);
        if (aux) for (int a = 0; a < numAux; ++a) if (aux[a]) for (int i = 0; i < n; ++i) { const int k = (adw + i) % (look - 1); for (int c = 0; c < 2; ++c) std::swap (adl[a][c][k], aux[a][c][i]); }
        adw = (adw + n) % (look - 1);
        if (stem >= 0) { due.clear(); for (int c = 0; c < 2; ++c) juce::FloatVectorOperations::copy (main[c], sum.getReadPointer (c), n); return; }
        master (S, mod, main, n);
        if (clk > 0) for (int i = 0; i < n; ++i) { if (clkT >= 0) { const float x = (float) (.3 * std::sin (2 * pi_ * clk * clkT / sr) * std::exp (-clkT / sr / .012)); main[0][i] += x; main[1][i] += x; } if (++clkT > sr * .08) { clk = 0; break; } }
    }
    void addPending (int offset, Hit h) { if (pend.size() < 256) pend.push_back ({ offset, h }); }

private:
    // ohne laufenden Beat: Kombos sofort in eigenem Takt, K.O. trifft beim Loslassen
    void idle (const State& S, int n, double per)
    {
        const bool held = koHeld; if (! held && koWas) pend.push_back ({ 0, { boom, 0, 1, 0, 0 } }); koWas = held;
        if (const int w = wantCombo.exchange (-1); juce::isPositiveAndBelow (w, (int) S.combos.size())) { idleCombo = w; idlePos = 0; }
        if (idleCombo < 0) return; if (idleCombo >= (int) S.combos.size()) { idleCombo = -1; return; } const auto& c = S.combos[(size_t) idleCombo]; const double end = idlePos + n * per;
        for (auto& x : c.h) if (x.o >= idlePos && x.o < end) if (const int l = comboPad (S, x.type); l >= 0) { const int off = juce::jlimit (0, n - 1, (int) ((x.o - idlePos) / per)); if (pend.size() < 500) pend.push_back ({ off, { l, 0, x.v, x.p, 0 } }); if (onHit) onHit (l, x.v, off); }
        std::sort (pend.begin(), pend.end(), [] (auto& a, auto& b) { return a.first < b.first; }); idlePos = end; if (idlePos >= c.len) idleCombo = -1;
    }
    void hitBoom (int offset) { Voice* v = &voices[1]; for (auto& x : voices) if (! x.live) { v = &x; break; } *v = Voice(); v->live = true; v->age = ++age; v->l = -1; v->wait = offset; v->s[0] = boomS; v->inc = SR / sr; v->vel = v->pk = .9f; v->at = .0005; v->gl = v->gr = .7071f; }
    // Hall-Anteil des K.O.-Aufbaus, je Kanal gleich geglättet
    float kSendAt (int, int c) { if (c == 0) kSend += (kT * .4f - kSend) * sK; return kSend; }
    static constexpr double pi_ = pi;
    struct Voice { bool live = false, punch = false; uint64_t age = 0; int l = 0, choke = 0, wait = 0, chokeAt = -1; SP s[2]; double pos[2] {}, inc = 1, t = 0, at = 0, decT = 1e9, decC = 1; float mix = 1, first = 1, vel = 1, pk = 1, gl = 1, gr = 1; double env = 0, rel = 1; };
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
            for (int j = 0; j < 2; ++j) if (v.s[j] && v.pos[j] < (double) v.s[j]->d.size()) { x += interp (v.s[j]->d, v.pos[j]) * (j ? v.mix : v.first); v.pos[j] += v.inc; any = true; }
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
        lo.shelf (false, 160, -S.mTone * 7, sr); hi.shelf (true, 4500, S.mTone * 7, sr); ms.set (S.mDrive * .6f + .3f * (float) tire, 0); size_t di = 0;
        const float f = mod.mFilt; const bool L = f < -.01f, H = f > .01f; if (L) mlp.lp (20000 * std::pow (.004f, -f), 1.1, sr); if (H) mhp.hp (20 * std::pow (300.0f, f), 1.1, sr);
        const float thr = -28 * S.mComp, mk = juce::Decibels::decibelsToGain (-thr * .4f), aC = (float) std::exp (-1 / (.012 * sr)), rC = (float) std::exp (-1 / (.16 * sr)), rel = (float) (1 - std::exp (-1 / (.07 * sr))), ceil = juce::Decibels::decibelsToGain (-1.0f);
        const float tg = juce::Decibels::decibelsToGain (S.mVol + mod.mVol, -60.0f); if (outG < 0) outG = tg;
        const auto *a = sum.getReadPointer (0), *b = sum.getReadPointer (1);
        for (int i = 0; i < n; ++i)
        {
            for (; di < due.size() && due[di].first <= i; ++di) { const auto& r = due[di].second; kT = (float) r.k; gT = r.quiet ? 0.0f : 1.0f; tire = r.f; if (r.drop) { kHz = 10; kSend = 0; gate = 1; koF.reset(); } }
            const bool kOn = kT > 0 || kHz > 11; if (kOn) { kHz += ((kT > 0 ? 20 * std::pow (45.0, (double) kT) : 10.0) - kHz) * sK; if (i % 16 == 0) koF.hp (kHz, .75, sr); } gate += (gT - gate) * sG;
            float x[2] = { a[i] * gate, b[i] * gate }; if (kOn) for (int c = 0; c < 2; ++c) x[c] = koF.run (c, x[c]);
            for (int c = 0; c < 2; ++c) { x[c] = hi.run (c, lo.run (c, x[c])); if (L) x[c] = mlp.run (c, x[c]); if (H) x[c] = mhp.run (c, x[c]); if (ms.active()) x[c] = ms (x[c]); }
            const float lv = juce::Decibels::gainToDecibels (std::max (std::abs (x[0]), std::abs (x[1])), -90.0f), ov = lv - thr, gr = thr > -.1f ? 0 : ov <= -4 ? 0 : ov >= 4 ? ov * .6667f : .6667f * (ov + 4) * (ov + 4) / 16;
            cEnv = gr + (cEnv - gr) * (gr > cEnv ? aC : rC); outG += (tg - outG) * .002f;
            const float g = (cEnv > .001f ? juce::Decibels::decibelsToGain (-cEnv) : 1.0f) * mk * outG; x[0] *= g; x[1] *= g;
            // Limiter: 64 Samples Vorausschau, gleitendes Minimum + Mittelwert, daher kein Überschwingen
            need[lw] = std::min (1.0f, ceil / std::max (1e-6f, std::max (std::abs (x[0]), std::abs (x[1])))); float mn = 1; for (float q : need) mn = std::min (mn, q);
            gHold = std::min (mn, gHold + (1 - gHold) * rel); smSum += gHold - sm[lw]; sm[lw] = gHold; lim[0][lw] = x[0]; lim[1][lw] = x[1];
            lw = (lw + 1) % look; const float q = std::min (1.0f, (float) (smSum / look)); out[0][i] = juce::jlimit (-ceil, ceil, lim[0][lw] * q); out[1][i] = juce::jlimit (-ceil, ceil, lim[1][lw] * q);
        }
        due.clear();
    }

    double sr = SR; int block = 0; std::array<Voice, 48> voices; std::array<Chan, maxPads> ch; juce::AudioBuffer<float> sum, rin, din; std::unique_ptr<juce::dsp::Convolution> conv;
    std::vector<std::vector<float>> dl; size_t dw = 0; Biquad rhp, dbp, lo, hi, mlp, mhp; Shaper ms; float cEnv = 0, gHold = 1, outG = -1, need[look], sm[look], lim[2][look]; double smSum = look; int lw = 0;
    float adl[numAux][2][look] {}; int adw = 0; struct Q { double at; Hit h; }; std::vector<Q> queue; Hits tmp; std::vector<std::pair<int, Hit>> pend; bool running = false; double expect = 0; int next = 0; uint64_t age = 0;
    Fight fight; bool koWas = false; struct Mark { double at; StepInfo r; }; std::vector<Mark> marks; std::vector<std::pair<int, StepInfo>> due; Biquad koF; double kHz = 10, tire = 0; float kSend = 0, gate = 1, kT = 0, gT = 1, sK = .001f, sG = .01f; int idleCombo = -1; double idlePos = 0;
    const SP boomS = std::make_shared<Smp> (Smp { synth::kickSynth ({ 260, 36, .045, .75, 1, 3.5 }) }); double clk = 0; int clkT = 0;
};
} // namespace ko

// What standin.h declares, and what the page's worker can call: see "Called from outside".

#include <map>
#ifdef __wasm__
#define FROM_OUTSIDE(name) extern "C" __attribute__((export_name(#name)))
#else
#define FROM_OUTSIDE(name) extern "C"
#endif

// --- Clock and chance ---

static uint32_t clockMs = 0;
unsigned long millis() { return clockMs; }
unsigned long micros() { return clockMs * 1000; }

// Marsaglia's xorshift, 32 bits. Always 0 until it's given a number to start from.
static uint32_t chance = 0;
uint32_t standinRandom() {
  chance ^= chance << 13;
  chance ^= chance >> 17;
  chance ^= chance << 5;
  return chance;
}

long map(long v, long fromLow, long fromHigh, long toLow, long toHigh) {
  if (fromHigh == fromLow) return -1;
  return (v - fromLow) * (toHigh - toLow) / (fromHigh - fromLow) + toLow;
}

// --- Memory: always enough ---

extern "C" {
void *d_malloc(size_t size) { return malloc(size); }
void *d_calloc(size_t count, size_t size) { return calloc(count, size); }
void *d_realloc_malloc(void *ptr, size_t size) {
  void *moved = realloc(ptr, size);
  if (moved) return moved;
  free(ptr);
  return malloc(size);
}
}
void *allocate_buffer(size_t size, uint32_t type) { return type & BFRALLOC_CLEAR ? calloc(1, size) : malloc(size); }

// --- wled.h, with the values it starts with ---

NoFiles WLED_FS;
NoNetwork dnsServer, WiFi;
byte bri = 128, briOld = 0, briT = 0, briLast = 128, briNlT = 0, briMultiplier = 100;
byte colPri[4] = {255, 160, 0, 0}, colSec[4] = {0}, colNlT[4] = {0};
byte effectCurrent = 0, effectSpeed = 128, effectIntensity = 128, effectPalette = 0;
bool gammaCorrectCol = true, gammaCorrectBri = false;
float gammaCorrectVal = 2.2f;
byte paletteBlend = 0, randomPaletteChangeTime = 5, lastRandomIndex = 0, blendingStyle = 0;
bool useHarmonicRandomPalette = true;
uint16_t transitionDelay = 750;
bool transitionActive = false, jsonTransitionOnce = false, stateChanged = false;
unsigned long transitionStartTime = 0, lastInterfaceUpdate = 0, presetsModifiedTime = 0;
byte interfaceUpdateCallMode = 0, errorFlag = 0;
bool nightlightActive = false, nightlightActiveOld = false;
byte nightlightMode = NL_MODE_FADE, nightlightTargetBri = 0, nightlightDelayMins = 60, macroNl = 0;
uint32_t nightlightDelayMs = 10;
unsigned long nightlightStartTime = 0, lastNlUpdate = 0;
byte currentPreset = 0, presetCycCurr = 0;
int8_t currentPlaylist = -1;
bool doAdvancePlaylist = false, doReboot = false;
byte realtimeMode = 0, realtimeOverride = 0;
bool realtimeRespectLedMaps = true, useMainSegmentOnly = false, arlsDisableGammaCorrection = true, arlsForceMaxBri = false;
bool sendNotificationsRT = false, nodeBroadcastEnabled = false, apActive = false;
byte syncGroups = 1, receiveGroups = 1;
byte currentLedmap = 0;
int8_t loadLedmap = -1;
uint32_t ledMaps = 1;
time_t localTime = 0;
JsonDocument *pDoc = nullptr;
std::vector<BusConfig> busConfigs;
std::vector<CRGBPalette16> customPalettes;
std::vector<UsermodPalette> usermodPalettes;
WS2812FX strip;
void WS2812FX::setUpMatrix() {} // only for 2D panels

bool requestJSONBufferLock(uint8_t, bool) { return true; }
void releaseJSONBufferLock() {}
bool readObjectFromFile(const char *, const char *, JsonDocument *, const JsonDocument *) { return false; }
void enumerateLedmaps() {}
void notify(byte, bool) {}
void sendSysInfoUDP() {}
static bool told = false;
void sendDataWs(void *) { told = true; }
void realtimeLock(uint32_t, byte) {}
void exitRealtime() {}
void handleOverlayDraw() {}
void setTimeFromAPI(uint32_t) {}
bool handleSet(void *, const String &, bool) { return false; }
// No sound: WLED makes some up.
bool UsermodManager::getUMData(um_data_t **, uint8_t) { return false; }

// --- The output: nothing is sent anywhere, the colors are read before that ---

int16_t Bus::_cct = -1;
uint8_t Bus::_gAWM = 255;
size_t BusConfig::memUsage() const { return 0; }

class BusToNowhere : public Bus {
 public:
  BusToNowhere(const BusConfig &c) : Bus(c.type, c.start, c.autoWhite, c.count) {
    _hasRgb = hasRGB(c.type);
    _hasWhite = hasWhite(c.type);
    _hasCCT = false;
    _valid = true;
  }
  void show() override {}
  void setPixelColor(unsigned, uint32_t) override {}
};

namespace BusManager {
std::vector<std::unique_ptr<Bus>> busses;
uint16_t _gMilliAmpsUsed = 0, _gMilliAmpsMax = 0;
bool _useABL = false;
uint8_t getI(uint8_t, const uint8_t *, uint8_t) { return 1; }
int add(const BusConfig &c, bool) {
  busses.push_back(std::unique_ptr<Bus>(new BusToNowhere(c)));
  return busses.size() - 1;
}
void removeAll() { busses.clear(); }
void initializeABL() {}
void show() {}
void setPixelColor(unsigned, uint32_t) {}
void setSegmentCCT(int16_t, bool) {}
}

// --- Presets: the page hands them over as text ---

static std::map<byte, std::string> presets;
static byte presetToApply = 0, presetCallMode = 0;

bool applyPresetFromPlaylist(byte index) {
  presetToApply = index;
  presetCallMode = CALL_MODE_DIRECT_CHANGE;
  return true;
}
bool applyPreset(byte index, byte callMode) {
  unloadPlaylist();
  presetToApply = index;
  presetCallMode = callMode;
  return true;
}
// The page takes care of saving.
void savePreset(byte, const char *, JsonObject) {}
void deletePreset(byte) {}

// As in WLED's presets.cpp.
static void handlePresets() {
  if (!presetToApply) return;
  const byte id = presetToApply, mode = presetCallMode;
  presetToApply = presetCallMode = 0;
  const auto found = presets.find(id);
  if (found == presets.end() || deserializeJson(*pDoc, found->second)) return;
  JsonObject content = pDoc->as<JsonObject>();
  const bool changes = !content["seg"].isNull() || !content["on"].isNull() || !content["bri"].isNull() || !content["nl"].isNull() || !content["ps"].isNull() || !content["playlist"].isNull();
  content.remove("ps");
  deserializeState(content, CALL_MODE_NO_NOTIFY, id);
  if (changes) currentPreset = id;
  stateUpdated(mode);
  updateInterfaces(mode);
}

// --- Called from outside ---

void mode_static();                     // FX.cpp
uint8_t *leftOutPalette(uint32_t id);  // added to palettes.cpp by build.mjs

static char text[65536];
static uint8_t *colors = nullptr;
static uint16_t between = 0;

/** Where text and colors are handed over, both ways: 64 KB. */
FROM_OUTSIDE(text) char *textBuffer() { return text; }

/** Before anything else, even before the program's own start: the same number gives the same chance. */
FROM_OUTSIDE(seed) void seed(uint32_t n) { chance = n ? n : 1; }

/** `gamma`: the controller's color gamma times 100, 0 for none. It decides how layers mix. */
FROM_OUTSIDE(start) void start(uint32_t lights, uint32_t white, uint32_t fps, uint32_t gamma) {
  if (!pDoc) pDoc = new DynamicJsonDocument(JSON_BUFFER_SIZE);
  if (gamma) gammaCorrectVal = gamma / 100.0f;
  gammaCorrectCol = gamma > 0;
  NeoGammaWLEDMethod::calcGammaTable(gammaCorrectVal);
  uint8_t pins[OUTPUT_MAX_PINS] = {0};
  busConfigs.emplace_back(white ? TYPE_SK6812_RGBW : TYPE_WS2812_RGB, pins, 0, lights);
  strip.setTargetFps(fps);
  strip.setTransition(0);
  strip.finalizeInit();
  strip.makeAutoSegments();
  colors = static_cast<uint8_t *>(calloc(strip.getLengthTotal(), 3));
  colorUpdated(CALL_MODE_INIT);
  strip.setTransition(transitionDelay);
}

/** The least time between two frames, in ms: a long string of lights takes longer than WLED would like. */
FROM_OUTSIDE(pace) void pace(uint32_t ms) { between = ms; }

/** WLED's settings for palettes: how their ends meet, and how often "Random Cycle" changes and whether its colors match. */
FROM_OUTSIDE(blending) void blending(uint32_t mode, uint32_t seconds, uint32_t harmonic) {
  paletteBlend = mode;
  randomPaletteChangeTime = seconds;
  useHarmonicRandomPalette = harmonic;
}

/** What a controller gets over its web socket, `length` bytes in the text buffer. */
FROM_OUTSIDE(command) uint32_t command(uint32_t length) {
  if (deserializeJson(*pDoc, static_cast<const char *>(text), length)) return 0;
  JsonObject root = pDoc->as<JsonObject>();
  if (root.isNull()) return 0;
  deserializeState(root);
  return 1;
}

/** Its state, as from /json/state, into the text buffer. Returns its length. */
FROM_OUTSIDE(state) uint32_t state() {
  serializeState(pDoc->to<JsonObject>());
  return serializeJson(*pDoc, text, sizeof(text));
}

/** What WLED would keep in a preset for how it is now. */
FROM_OUTSIDE(kept) uint32_t kept() {
  serializeState(pDoc->to<JsonObject>(), true, true, true);
  return serializeJson(*pDoc, text, sizeof(text));
}

/** Whether something changed since the last time this was asked: when a controller would tell everyone. */
FROM_OUTSIDE(changed) uint32_t changed() {
  const bool is = told;
  told = false;
  return is;
}

/** The names of the effects and which settings they have, and the names of the palettes. */
FROM_OUTSIDE(names) uint32_t names() {
  JsonObject root = pDoc->to<JsonObject>();
  serializeModeNames(root.createNestedArray("effects"));
  root["palettes"] = serialized(JSON_palette_names);
  return serializeJson(*pDoc, text, sizeof(text));
}

/** As from /json/palx: what the palettes look like, some at a time. */
FROM_OUTSIDE(palettes) uint32_t palettes(uint32_t page) {
  serializePalettes(pDoc->to<JsonObject>(), page);
  return serializeJson(*pDoc, text, sizeof(text));
}

/** The colors of a palette that isn't in here: four bytes for each stop, up to and with the one at 255. */
FROM_OUTSIDE(palette) void palette(uint32_t id, uint32_t length) {
  if (id < FIXED_PALETTE_COUNT) {
    uint8_t *own = leftOutPalette(id);
    if (own) memcpy(own, text, min(length, (uint32_t)72));
  } else if (id <= WLED_CUSTOM_PALETTE_ID_BASE && id > WLED_CUSTOM_PALETTE_ID_BASE - WLED_MAX_CUSTOM_PALETTES) {
    // The owner's own. The controller tells these in 16 steps.
    const size_t at = WLED_CUSTOM_PALETTE_ID_BASE - id;
    while (customPalettes.size() <= at) customPalettes.push_back(CRGBPalette16(CRGB(128, 128, 128)));
    for (int i = 0; i < 16 && i * 4u < length; i++) customPalettes[at][i] = CRGB(byte(text[i * 4 + 1]), byte(text[i * 4 + 2]), byte(text[i * 4 + 3]));
  }
}

/** An effect that this controller has and the simulator doesn't: WLED shows those for 2D panels as Solid. */
FROM_OUTSIDE(solid) void solid(uint32_t id) { strip.addEffect(id, &mode_static, "-"); }

/** A preset's content, for "ps" and playlists. None to forget it. */
FROM_OUTSIDE(preset) void preset(uint32_t id, uint32_t length) {
  if (length) presets[id] = std::string(text, length);
  else presets.erase(id);
}

/** Lets the time go on until then. Returns when the newest frame was made, 0 if there's no new one. */
FROM_OUTSIDE(run) uint32_t run(uint32_t until) {
  uint32_t made = 0;
  // After a long pause there's nothing to catch up with: the effects go by the clock.
  if (until - clockMs > 1000) clockMs = until - 1;
  while (clockMs != until) {
    clockMs++;
    // As WLED's loop(), which goes round about once a millisecond.
    handleTransitions();
    handleNightlight();
    handlePlaylist();
    handlePresets();
    if (clockMs - strip.getLastShow() < between) continue;
    const uint32_t before = strip.getLastShow();
    strip.service();
    if (strip.getLastShow() != before) made = clockMs;
  }
  return made;
}

/** The time the effects go by. WLED takes it as "tb". */
FROM_OUTSIDE(now) uint32_t now() { return clockMs + strip.timebase; }

/** Red, green and blue of every light, as in WLED's live view: before gamma and overall brightness, white added. */
FROM_OUTSIDE(frame) const uint8_t *frame() {
  uint8_t *out = colors;
  for (size_t i = 0; i < strip.getLengthTotal(); i++) {
    const uint32_t c = strip.getPixelColor(i);
    const uint8_t w = W(c);
    *out++ = bri ? qadd8(w, R(c)) : 0;
    *out++ = bri ? qadd8(w, G(c)) : 0;
    *out++ = bri ? qadd8(w, B(c)) : 0;
  }
  return colors;
}

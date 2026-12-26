// Stands in for wled.h, the Arduino toolkit and the chip, so that WLED's own files compile
// unchanged. The compiler reads it before each of them (-include). What it declares is defined
// in standin.cpp. "wled_declarations.h" is made by build.mjs, out of WLED's fcn_declare.h.
#pragma once

// These headers of WLED's aren't wanted: their guards say they've been read already.
#define WLED_H
#define WLED_FCN_DECLARE_H
#define WLED_PIN_MANAGER_H

#include <algorithm>
#include <cctype>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <ctime>
#include <functional>
#include <memory>
#include <new>
#include <string>
#include <vector>
#include <pgmspace.h>

// --- Arduino ---

typedef uint8_t byte;
typedef bool boolean;
typedef unsigned int uint;
using std::abs;
using std::max;
using std::min;
#ifndef PI
#define PI 3.1415926535897932384626433832795
#define HALF_PI 1.5707963267948966192313216916398
#define TWO_PI 6.283185307179586476925286766559
#define DEG_TO_RAD 0.017453292519943295769236907684886
#endif
#ifndef M_TWOPI
#define M_TWOPI (M_PI * 2.0)
#endif
#undef constrain
#define constrain(v, low, high) ((v) < (low) ? (low) : ((v) > (high) ? (high) : (v)))
#define bitRead(v, b) (((v) >> (b)) & 0x01)
#define bitSet(v, b) ((v) |= (1UL << (b)))
#define bitClear(v, b) ((v) &= ~(1UL << (b)))
#define bitWrite(v, b, x) ((x) ? bitSet(v, b) : bitClear(v, b))
#define radians(d) ((d) * DEG_TO_RAD)
#define F(s) (s)
#define FPSTR(s) (s)
#define IRAM_ATTR
#define DEBUG_PRINT(x)
#define DEBUG_PRINTLN(x)
#define DEBUG_PRINTF(x...)
#define DEBUG_PRINTF_P(x...)

// The clock is set from outside, see run() in standin.cpp.
unsigned long millis();
unsigned long micros();
inline void delay(unsigned long) {}
inline void yield() {}
long map(long v, long fromLow, long fromHigh, long toLow, long toHigh);

struct String : std::string {
  String(const char *s = "") : std::string(s ? s : "") {}
  String(const std::string &s) : std::string(s) {}
  explicit String(int n) : std::string(std::to_string(n)) {}
};
class Print;
struct IPAddress {
  IPAddress(uint32_t = 0) {}
};

// --- Files: there are none ---

struct File {
  int available() { return 0; }
  void close() {}
  bool find(const char *) { return false; }
  size_t readBytesUntil(char, char *, size_t) { return 0; }
  size_t readBytes(char *, size_t) { return 0; }
  int read() { return -1; }
  explicit operator bool() const { return false; }
};
struct NoFiles {
  bool exists(const char *) { return false; }
  bool remove(const char *) { return true; }
  File open(const char *, const char *) { return File(); }
};
extern NoFiles WLED_FS;

// --- The chip ---

// The one place all of WLED's chance comes from.
uint32_t standinRandom();
#define HW_RND_REGISTER standinRandom()
#ifdef __XTENSA__
#include <esp_heap_caps.h>
#else
#define MALLOC_CAP_INTERNAL 0
#define MALLOC_CAP_8BIT 0
inline void heap_caps_free(void *p) { free(p); }
inline size_t heap_caps_get_free_size(int) { return 1 << 24; }
inline size_t heap_caps_get_largest_free_block(int) { return 1 << 24; }
#endif
enum class PinOwner : uint8_t { None, BusOnOff };
namespace PinManager {
inline bool deallocatePin(byte, PinOwner) { return true; }
}

// --- wled.h ---

#define ARDUINOJSON_ENABLE_PROGMEM 0
#include "src/dependencies/json/ArduinoJson-v6.h"
#include "const.h"
#include "colors.h"
#include "wled_declarations.h"
// Without the ESP32's name it doesn't ask for the network toolkit.
#undef ARDUINO_ARCH_ESP32
#include "bus_manager.h"
#define ARDUINO_ARCH_ESP32

extern byte bri, briOld, briT, briLast, briNlT, briMultiplier;
extern byte colPri[4], colSec[4], colNlT[4];
extern byte effectCurrent, effectSpeed, effectIntensity, effectPalette;
extern bool gammaCorrectCol, gammaCorrectBri;
extern float gammaCorrectVal;
extern byte paletteBlend, randomPaletteChangeTime, lastRandomIndex, blendingStyle;
extern bool useHarmonicRandomPalette;
extern uint16_t transitionDelay;
extern bool transitionActive, jsonTransitionOnce, stateChanged;
extern unsigned long transitionStartTime, lastInterfaceUpdate, presetsModifiedTime;
extern byte interfaceUpdateCallMode, errorFlag;
extern bool nightlightActive, nightlightActiveOld;
extern byte nightlightMode, nightlightTargetBri, nightlightDelayMins, macroNl;
extern uint32_t nightlightDelayMs;
extern unsigned long nightlightStartTime, lastNlUpdate;
extern byte currentPreset, presetCycCurr;
extern int8_t currentPlaylist;
extern bool doAdvancePlaylist, doReboot;
extern byte realtimeMode, realtimeOverride;
extern bool realtimeRespectLedMaps, useMainSegmentOnly, arlsDisableGammaCorrection, arlsForceMaxBri;
extern bool sendNotificationsRT, nodeBroadcastEnabled, apActive;
extern byte syncGroups, receiveGroups;
extern byte currentLedmap;
extern int8_t loadLedmap;
extern uint32_t ledMaps;
extern time_t localTime;
extern JsonDocument *pDoc;
extern std::vector<BusConfig> busConfigs;

// Some effects show the time of day, on 2D panels only. Nothing here is one.
inline int hour(time_t) { return 0; }
inline int minute(time_t) { return 0; }
inline int second(time_t) { return 0; }

// led.cpp
void setValuesFromSegment(uint8_t s);
#define setValuesFromFirstSelectedSeg() setValuesFromSegment(strip.getFirstSelectedSegId())
void toggleOnOff();
void applyBri();
void applyFinalBri();
void stateUpdated(byte callMode);
void updateInterfaces(uint8_t callMode);
void handleTransitions();
void handleNightlight();
void colorUpdated(byte callMode);
byte scaledBri(byte in);
// playlist.cpp
void unloadPlaylist();
int16_t loadPlaylist(JsonObject playlistObject, byte presetId = 0);
void handlePlaylist();
void serializePlaylist(JsonObject obj);
// json.cpp
bool deserializeState(JsonObject root, byte callMode = CALL_MODE_DIRECT_CHANGE, byte presetId = 0);
void serializeState(JsonObject root, bool forPreset = false, bool includeBri = true, bool segmentBounds = true, bool selectedSegmentsOnly = false);
void serializePalettes(JsonObject root, int page);
void serializeModeNames(JsonArray arr);
// presets.cpp, small versions
bool applyPreset(byte index, byte callMode = CALL_MODE_DIRECT_CHANGE);
bool applyPresetFromPlaylist(byte index);
void savePreset(byte index, const char *pname = nullptr, JsonObject saveobj = JsonObject());
void deletePreset(byte index);
// What a controller does with others, and a simulator doesn't.
void notify(byte callMode, bool followUp = false);
void sendSysInfoUDP();
void sendDataWs(void *client = nullptr);
void realtimeLock(uint32_t timeoutMs, byte md = REALTIME_MODE_GENERIC);
void exitRealtime();
void handleOverlayDraw();
void setTimeFromAPI(uint32_t timein);
bool handleSet(void *request, const String &req, bool apply = true);
bool readObjectFromFile(const char *file, const char *key, JsonDocument *dest, const JsonDocument *filter = nullptr);
namespace UsermodManager {
bool getUMData(um_data_t **um_data, uint8_t mod_id = 0);
inline bool readFromJsonState(JsonObject) { return false; }
inline void addToJsonState(JsonObject) {}
inline void onStateChange(uint8_t) {}
}
struct NoNetwork {
  void stop() {}
  void softAPdisconnect(bool) {}
};
extern NoNetwork dnsServer, WiFi;
struct WLED {
  static WLED &instance() {
    static WLED it;
    return it;
  }
  void initAP(bool = false) {}
};
#ifndef USERMOD_ID_AUDIOREACTIVE
#define USERMOD_ID_AUDIOREACTIVE 32
#endif

#include "FX.h"
extern WS2812FX strip;

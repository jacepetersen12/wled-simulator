// Runs the cases as an ESP32 does, in Espressif's emulator: see reference.mjs, which puts them
// at 0x150000 in the flash. It starts anew for each, so nothing is left of the one before.

#include <esp_partition.h>
#include <esp_spi_flash.h>
#include <esp_system.h>
#include <esp_task_wdt.h>
#include <esp_attr.h>

extern "C" {
char *textBuffer();
void seed(uint32_t);
void start(uint32_t, uint32_t, uint32_t, uint32_t);
uint32_t command(uint32_t);
uint32_t run(uint32_t);
const uint8_t *frame();
void disableCore0WDT();
}

RTC_NOINIT_ATTR static uint32_t mark, next;
static uint32_t place = 0x150000;

static uint32_t number() {
  uint32_t n;
  spi_flash_read(place, &n, 4);
  place += 4;
  return n;
}

static uint32_t crc(const uint8_t *p, size_t n) {
  uint32_t c = 0xffffffff;
  while (n--) {
    c ^= *p++;
    for (int k = 0; k < 8; k++) c = c & 1 ? c >> 1 ^ 0xedb88320 : c >> 1;
  }
  return ~c;
}

void setup() {
  disableCore0WDT();
  if (mark != 0x51A7E5) {
    mark = 0x51A7E5;
    next = 0;
  }
  const uint32_t count = number();
  if (next >= count) {
    printf("\nDONE\n");
    fflush(stdout);
    while (true) vTaskDelay(1000);
  }
  // Where each case starts.
  place += next * 4;
  place = 0x150000 + number();
  const uint32_t id = number(), lights = number(), white = number(), gamma = number(), chance = number(), ms = number(), every = number(), full = number(), steps = number();
  seed(chance);
  start(lights, white, 42, gamma);
  uint32_t left = steps, at = left ? number() : 0;
  printf("\nCASE %u\n", (unsigned)id);
  for (uint32_t t = every, n = 0; t <= ms; t += every, n++) {
    while (left && at < t) {
      const uint32_t length = number();
      spi_flash_read(place, textBuffer(), (length + 3) & ~3);
      place += (length + 3) & ~3;
      if (!command(length)) printf("FAIL command\n");
      if (--left) at = number();
    }
    run(t);
    const uint8_t *f = frame();
    printf("%08x\n", (unsigned)crc(f, lights * 3));
    if (n % full == 0) {
      for (uint32_t i = 0; i < lights * 3; i++) printf("%02x", f[i]);
      printf("\n");
    }
  }
  printf("END\n");
  fflush(stdout);
  next++;
  esp_restart();
}
void loop() {}

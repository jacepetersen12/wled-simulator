// Stands in for the chip's header of this name: here, constants are in ordinary memory.
#pragma once
#include <cstdint>
#include <cstring>
#define PROGMEM
#define PSTR(s) (s)
#define pgm_read_byte(a) (*(const uint8_t *)(a))
#define pgm_read_word(a) (*(const uint16_t *)(a))
#define pgm_read_dword(a) (*(const uint32_t *)(a))
#define pgm_read_byte_near(a) pgm_read_byte(a)
#define memcpy_P memcpy
#define strcpy_P strcpy
#define strncpy_P strncpy
#define strcmp_P strcmp
#define strncmp_P strncmp
#define strlen_P strlen
#define strcat_P strcat
#define strchr_P strchr
#define strstr_P strstr
#define sprintf_P sprintf
#define snprintf_P snprintf

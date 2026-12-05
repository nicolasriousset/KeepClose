/*
 * KeepClose — test de portée sur Seeed XIAO nRF52840 (Arduino, paquet de cartes « Seeed nRF52 Boards »)
 *
 * Émet la trame d'une balise KeepClose non appairée, à +8 dBm. Aucune autre fonction : pas de bouton,
 * pas de buzzer, pas de service de commande. La montre l'affiche comme une balise non appairée (ligne
 * bleue), avec son signal, ce qui permet de la comparer à un Puck.js posé à côté.
 * Relevés du 2026-12-05 : voir firmware/VALIDATION.md.
 */
#include <Adafruit_TinyUSB.h>
#include <bluefruit.h>

void setup() {
  Bluefruit.begin();
  Bluefruit.setTxPower(8);   // maximum du nRF52840 (le Puck.js plafonne à +4 dBm)
  // Company ID 0xFFFF, puis "KC", type 0x02 (balise), bracelet propriétaire 0x0000
  uint8_t mfr[] = { 0xFF, 0xFF, 0x4B, 0x43, 0x02, 0x00, 0x00 };
  Bluefruit.Advertising.addFlags(BLE_GAP_ADV_FLAGS_LE_ONLY_GENERAL_DISC_MODE);
  Bluefruit.Advertising.addManufacturerData(mfr, sizeof(mfr));
  Bluefruit.Advertising.setInterval(800, 800);   // 500 ms (unités de 0,625 ms), comme le Puck.js
  Bluefruit.Advertising.start(0);
}

void loop() { delay(1000); }

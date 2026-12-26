// Sensor de velocidade e cadencia Bluetooth (CSC) para bike de spinning WCT Fitness
// Placa: ESP32  |  Biblioteca: NimBLE-Arduino 2.x (h2zero)
//
// Ligacao (cabo do sensor DESCONECTADO do painel):
//   fio 1 do sensor -> GPIO 27
//   fio 2 do sensor -> GND

#include <Arduino.h>
#include <NimBLEDevice.h>

// ---------------- AJUSTES ----------------
const int   PINO_SENSOR = 27;

// Pulsos do sensor por volta completa do pedal.
// Sensor no pedivela = 1.0. Sensor no volante = meca (veja abaixo).
// Calibracao: abra o Monitor Serial, de 20 voltas no pedal
// e divida o aumento de "pulsos" por 20.
const float PULSOS_POR_VOLTA = 1.0f;

// Voltas da roda virtual por volta do pedal (define a velocidade).
// Com circunferencia de 2105 mm no relogio, 2.6 da ~29,6 km/h a 90 RPM.
// Para igualar ao painel: 2.6 x (velocidade do painel / velocidade do relogio).
const float RODA_POR_PEDAL = 2.6f;

// true = gera 80 RPM falsos, para testar o app sem a bike.
const bool  SIMULAR = false;
// -----------------------------------------

const int64_t SILENCIO_US = 10000;    // borda so vale apos 10 ms sem outra (debounce)
const int64_t PARADO_US   = 3000000;  // sem volta de pedal por 3 s = 0 RPM

QueueHandle_t fila;
NimBLECharacteristic* medida = nullptr;

uint32_t pulsos = 0;
int64_t  pulsoAnterior = 0;
uint32_t voltas = 0;          // voltas completas do pedal
int64_t  ultimaVolta = 0;     // instante da ultima volta, em us
float    rpm = 0;
uint32_t voltasRoda = 0;      // roda virtual
int64_t  ultimaRoda = 0;

void IRAM_ATTR aoMudar() {
  static int64_t ultimaBorda = 0;
  int64_t agora = esp_timer_get_time();
  bool valida = (agora - ultimaBorda) >= SILENCIO_US;
  ultimaBorda = agora;
  if (valida && digitalRead(PINO_SENSOR) == LOW) {
    BaseType_t acordou = pdFALSE;
    xQueueSendFromISR(fila, &agora, &acordou);
    if (acordou) portYIELD_FROM_ISR();
  }
}

// Converte pulsos em voltas do pedal, interpolando o instante exato
// quando a relacao de transmissao nao e um numero inteiro.
void processarPulso(int64_t t) {
  pulsos++;
  while ((double)(voltas + 1) * PULSOS_POR_VOLTA <= (double)pulsos + 1e-6) {
    double alvo = (double)(voltas + 1) * PULSOS_POR_VOLTA;
    double fracao = alvo - (double)(pulsos - 1);   // 0..1 dentro do intervalo
    int64_t instante = t;
    if (pulsos > 1) instante = pulsoAnterior + (int64_t)(fracao * (t - pulsoAnterior));
    int64_t duracao = instante - ultimaVolta;
    rpm = (voltas > 0 && duracao > 0 && duracao < PARADO_US) ? 60e6f / duracao : 0;
    voltas++;
    double roda = (double)voltas * RODA_POR_PEDAL;
    uint32_t inteiras = (uint32_t)(roda + 1e-6);
    if (inteiras > voltasRoda) {
      double sobra = roda - inteiras;
      if (sobra < 0) sobra = 0;
      // instante em que a roda virtual completou a ultima volta inteira
      ultimaRoda = (voltas > 1) ? instante - (int64_t)(sobra / RODA_POR_PEDAL * duracao) : instante;
      voltasRoda = inteiras;
    }
    ultimaVolta = instante;
  }
  pulsoAnterior = t;
}

void enviarBLE() {
  uint16_t v = (uint16_t)voltas;
  uint16_t e = (uint16_t)((ultimaVolta * 1024) / 1000000);  // unidade: 1/1024 s
  uint16_t w = (uint16_t)((ultimaRoda * 1024) / 1000000);
  uint8_t pacote[11] = {
    0x03,                                  // contem dados da roda e do pedivela
    (uint8_t)(voltasRoda), (uint8_t)(voltasRoda >> 8),
    (uint8_t)(voltasRoda >> 16), (uint8_t)(voltasRoda >> 24),
    (uint8_t)(w & 0xFF), (uint8_t)(w >> 8),
    (uint8_t)(v & 0xFF), (uint8_t)(v >> 8),
    (uint8_t)(e & 0xFF), (uint8_t)(e >> 8)
  };
  medida->setValue(pacote, sizeof(pacote));
  medida->notify();
}

void iniciarBLE() {
  NimBLEDevice::init("WCT Bike");
  NimBLEServer* servidor = NimBLEDevice::createServer();
  servidor->advertiseOnDisconnect(true);

  NimBLEService* csc = servidor->createService("1816");
  medida = csc->createCharacteristic("2A5B", NIMBLE_PROPERTY::NOTIFY);
  uint8_t recursos[2] = {0x03, 0x00};      // suporta velocidade e cadencia
  csc->createCharacteristic("2A5C", NIMBLE_PROPERTY::READ)->setValue(recursos, 2);
  csc->start();

  NimBLEAdvertising* anuncio = NimBLEDevice::getAdvertising();
  anuncio->setName("WCT Bike");
  anuncio->addServiceUUID("1816");
  anuncio->start();
}

void setup() {
  Serial.begin(115200);
  fila = xQueueCreate(32, sizeof(int64_t));
  pinMode(PINO_SENSOR, INPUT_PULLUP);
  if (!SIMULAR) attachInterrupt(digitalPinToInterrupt(PINO_SENSOR), aoMudar, CHANGE);
  iniciarBLE();
  Serial.println("segundos,pulsos,voltas,rpm");
}

void loop() {
  static int64_t proximoEnvio = 0;
  static int64_t proximoFalso = 0;
  int64_t agora = esp_timer_get_time();

  if (SIMULAR && agora >= proximoFalso) {
    processarPulso(agora);
    proximoFalso = agora + (int64_t)(60e6 / (80.0 * PULSOS_POR_VOLTA));
  }

  int64_t t;
  while (xQueueReceive(fila, &t, 0) == pdTRUE) processarPulso(t);

  if (agora >= proximoEnvio) {
    proximoEnvio = agora + 1000000;
    if (agora - ultimaVolta > PARADO_US) rpm = 0;
    enviarBLE();
    Serial.printf("%lu,%lu,%lu,%.1f\n", (unsigned long)(agora / 1000000),
                  (unsigned long)pulsos, (unsigned long)voltas, rpm);
  }
  delay(2);
}

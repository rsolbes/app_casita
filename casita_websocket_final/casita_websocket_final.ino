#include <Arduino.h>
#include <WiFi.h>
#include <LiquidCrystal_I2C.h>
#include <ezBuzzer.h>
#include <Wire.h>
#include <Adafruit_NeoPixel.h>
#include <DHT11.h>
#include "MFRC522_I2C.h"
#include <WebSocketsClient.h>
#include <ArduinoJson.h>
#include <HTTPClient.h>

// Pin Definitions
#define fanPin1 19
#define fanPin2 18
#define led_y 12
#define DHT11PIN 17
#define waterPin 34
#define gasPin 23
#define pyroelectric 14
#define BUZZER_PIN 25
#define LED_PIN 26
#define LED_COUNT 4
#define SDA_PIN 21
#define SCL_PIN 22
#define RST_PIN 4
#define btn1 16
#define btn2 27

// Musical Notes
#define NOTE_C5  523
#define NOTE_E5  659
#define NOTE_G5  784
#define NOTE_C6  1047
#define NOTE_A5  880
#define NOTE_B5  988
#define NOTE_E6  1319
#define NOTE_G4  392

// Servo PWM Pins
#define PWM_Pin2 13  // Door servo

// WiFi
const char* ssid = "DECO Solbes";
const char* password = "Solbes0000";
const char* serverIP = "192.168.0.112";
const int serverPort = 3000;

// Components
DHT11 dht11(DHT11PIN);
Adafruit_NeoPixel strip(LED_COUNT, LED_PIN, NEO_GRB + NEO_KHZ800);
ezBuzzer buzzer(BUZZER_PIN);
LiquidCrystal_I2C lcd(0x27, 16, 2);
MFRC522_I2C mfrc522(0x28, RST_PIN, &Wire);
WebSocketsClient webSocket;

// RFID Keys
const String KEY_ABIERTO = "7578B975";
const String KEY_DENEGADO = "D3240CE8";

// PWM Settings
int channel_PWM1 = 13;
int channel_PWM2 = 10;
int freq_PWM = 50;
int resolution_PWM = 10;

// Sensor Variables
int Rainwater = 0;
int gas = 0;
int pir = 0;
int t = 0;
int h = 0;
int btn_count = 0;

// State Variables
struct SmartHomeState {
  bool fanEnabled;
  bool yellowLedEnabled;
  int ledBrightness;
  float temperature;
  float humidity;
  int waterLevel;
  int gasLevel;
  bool motionDetected;
  bool doorLocked;
  String lastRFIDCard;
} state;

unsigned long lastSensorRead = 0;
const unsigned long SENSOR_INTERVAL = 2000;

void testServerConnection() {
  HTTPClient http;
  String url = String("http://") + serverIP + ":" + serverPort + "/api/status";
  
  Serial.print("Testing connection to: ");
  Serial.println(url);
  
  http.begin(url);
  int httpCode = http.GET();
  
  if (httpCode > 0) {
    Serial.printf("Server responded with code: %d\n", httpCode);
    if (httpCode == HTTP_CODE_OK) {
      String payload = http.getString();
      Serial.println("Server response: " + payload);
    }
  } else {
    Serial.printf("Connection failed: %s\n", http.errorToString(httpCode).c_str());
  }
  
  http.end();
}

void setup() {
  Serial.begin(115200);
  delay(1000);
  
  // Initialize pins
  pinMode(led_y, OUTPUT);
  pinMode(fanPin1, OUTPUT);
  pinMode(fanPin2, OUTPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  pinMode(btn1, INPUT);
  pinMode(btn2, INPUT);
  pinMode(pyroelectric, INPUT);
  
  // All off initially
  digitalWrite(led_y, LOW);
  digitalWrite(fanPin1, LOW);
  digitalWrite(fanPin2, LOW);
  
  // Initialize components
  strip.begin();
  strip.show();
  lcd.init();
  lcd.backlight();
  lcd.print("Initializing...");
  
  // Initialize I2C and RFID
  Wire.begin(SDA_PIN, SCL_PIN);
  mfrc522.PCD_Init();
  Serial.println("MFRC522 I2C initialized");
  
  // Initialize PWM for servos
  ledcAttach(PWM_Pin2, freq_PWM, resolution_PWM);
  ledcWrite(PWM_Pin2, 25);   // Door locked
  
  // Initialize state
  state.fanEnabled = false;
  state.yellowLedEnabled = false;
  state.ledBrightness = 100;
  state.doorLocked = true;
  
  // Connect to WiFi
  connectToWiFi();
  delay(2000);
  testServerConnection();
  
  // Connect to backend
  connectToBackend();
  
  lcd.clear();
  lcd.print("System Ready!");
  delay(2000);
  
  Serial.println("✅ Smart Home System Initialized!");
}

void loop() {
  webSocket.loop();
  buzzer.loop();
  
  // Read sensors
  if (millis() - lastSensorRead >= SENSOR_INTERVAL) {
    getSensorsData();
    updateLCD();
    sendState();
    lastSensorRead = millis();
  }
  
  // Handle buttons
  handleButtons();
  
  // Motion detection
  if (digitalRead(pyroelectric) == HIGH && !state.motionDetected) {
    state.motionDetected = true;
    playMotionAlert();
    sendState();
  } else if (digitalRead(pyroelectric) == LOW) {
    state.motionDetected = false;
  }
  
  // RFID check
  checkRFID();
  
  delay(10);
}

void connectToWiFi() {
  Serial.print("Connecting to WiFi: ");
  Serial.println(ssid);
  lcd.clear();
  lcd.print("Connecting WiFi");
  
  WiFi.begin(ssid, password);
  int attempts = 0;
  
  while (WiFi.status() != WL_CONNECTED && attempts < 20) {
    delay(500);
    Serial.print(".");
    attempts++;
  }
  
  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\n✅ WiFi connected!");
    Serial.print("IP: ");
    Serial.println(WiFi.localIP());
    lcd.clear();
    lcd.print("WiFi OK");
    lcd.setCursor(0, 1);
    lcd.print(WiFi.localIP());
  } else {
    Serial.println("\n❌ WiFi failed!");
    lcd.clear();
    lcd.print("WiFi FAILED");
  }
  delay(1000);
}

void connectToBackend() {
  Serial.print("Connecting to backend at ");
  Serial.print(serverIP);
  Serial.print(":");
  Serial.println(serverPort);
  
webSocket.begin(serverIP, serverPort, "/ws");
  webSocket.onEvent(webSocketEvent);
  webSocket.setReconnectInterval(5000);
}

void webSocketEvent(WStype_t type, uint8_t * payload, size_t length) {
  switch(type) {
    case WStype_DISCONNECTED:
      Serial.println("[WS] Disconnected");
      break;
      
    case WStype_CONNECTED:
      Serial.println("[WS] ✅ Connected to backend!");
      sendState();
      break;
      
    case WStype_TEXT:
      {
        String message = String((char *)payload);
        Serial.printf("[WS] Received: %s\n", message.c_str());
        processCommand(message);
      }
      break;
  }
}

void processCommand(String command) {
  DynamicJsonDocument doc(1024);
  DeserializationError error = deserializeJson(doc, command);
  
  if (error) {
    Serial.print("JSON parse error: ");
    Serial.println(error.c_str());
    return;
  }
  
  String action = doc["action"];
  
  if (action == "fan") {
    setFan(doc["value"]);
  }
  else if (action == "yellow_led") {
    setYellowLed(doc["value"]);
  }
  else if (action == "neopixel_color") {
    setNeoPixelColor(doc["r"], doc["g"], doc["b"]);
  }
  else if (action == "neopixel_brightness") {
    setNeoPixelBrightness(doc["brightness"]);
  }
  else if (action == "buzzer") {
    playTone(doc["frequency"], doc["duration"]);
  }
  else if (action == "lock") {
    lockDoor(doc["value"]);
  }
  else if (action == "play_melody") {
    playMelody();
  }
  
  sendState();
}

void setFan(bool enabled) {
  state.fanEnabled = enabled;
  if (enabled) {
    digitalWrite(fanPin1, LOW);
    analogWrite(fanPin2, 130);
    Serial.println("🌀 Fan ON");
  } else {
    digitalWrite(fanPin1, LOW);
    analogWrite(fanPin2, 0);
    Serial.println("🌀 Fan OFF");
  }
}

void setYellowLed(bool enabled) {
  state.yellowLedEnabled = enabled;
  digitalWrite(led_y, enabled ? HIGH : LOW);
  Serial.printf("💡 Yellow LED: %s\n", enabled ? "ON" : "OFF");
}

void setNeoPixelColor(int r, int g, int b) {
  colorWipe(strip.Color(r, g, b), 50);
  Serial.printf("🎨 RGB: %d,%d,%d\n", r, g, b);
}

void setNeoPixelBrightness(int brightness) {
  strip.setBrightness(brightness);
  strip.show();
  Serial.printf("✨ Brightness: %d\n", brightness);
}

void playTone(int frequency, int duration) {
  if (frequency > 0) {
    tone(BUZZER_PIN, frequency, duration);
    Serial.printf("🔊 Tone: %d Hz\n", frequency);
  }
}

void playMelody() {
  playTechIntro();
  Serial.println("🎵 Melody played");
}

void playMotionAlert() {
  tone(BUZZER_PIN, NOTE_A5, 100);
  delay(150);
  tone(BUZZER_PIN, NOTE_A5, 100);
  delay(150);
  noTone(BUZZER_PIN);
  Serial.println("⚠️ Motion detected!");
}

void lockDoor(bool locked) {
  state.doorLocked = locked;
  if (locked) {
    ledcWrite(PWM_Pin2, 25);   // Locked position
    Serial.println("🔒 Door LOCKED");
    playTone(NOTE_C6, 100);
  } else {
    ledcWrite(PWM_Pin2, 120);  // Unlocked position
    Serial.println("🔓 Door UNLOCKED");
    playTone(NOTE_E5, 100);
  }
  delay(100);
}

void getSensorsData() {
  // Temperature & Humidity
  int result = dht11.readTemperatureHumidity(t, h);
  state.temperature = (float)t;
  state.humidity = (float)h;
  
  // Water level sensor
  Rainwater = analogRead(waterPin);
  state.waterLevel = map(Rainwater, 0, 4095, 0, 100);
  
  // Gas sensor
  gas = digitalRead(gasPin);
  state.gasLevel = gas ? 100 : 0;
  
  // PIR motion sensor
  pir = digitalRead(pyroelectric);
  
  Serial.printf("🌡️ Temp: %d°C | 💧 Humidity: %d%% | 💦 Water: %d%% | ⚠️ Gas: %d%%\n",
                t, h, state.waterLevel, state.gasLevel);
}

void handleButtons() {
  static unsigned long lastButtonPress = 0;
  static bool lastBtn1State = HIGH;
  static bool lastBtn2State = HIGH;
  
  bool btn1State = digitalRead(btn1);
  bool btn2State = digitalRead(btn2);
  
  if (btn1State == LOW && lastBtn1State == HIGH && millis() - lastButtonPress > 50) {
    setFan(!state.fanEnabled);
    sendState();
    lastButtonPress = millis();
  }
  lastBtn1State = btn1State;
  
  if (btn2State == LOW && lastBtn2State == HIGH && millis() - lastButtonPress > 50) {
    sendState();
    lastButtonPress = millis();
  }
  lastBtn2State = btn2State;
}

void checkRFID() {
  if (!mfrc522.PICC_IsNewCardPresent()) return;
  if (!mfrc522.PICC_ReadCardSerial()) return;
  
  String uid_hex = uidToHexString(mfrc522.uid.uidByte, mfrc522.uid.size);
  Serial.print("📱 RFID Card: ");
  Serial.println(uid_hex);
  
  state.lastRFIDCard = uid_hex;
  
  lcd.clear();
  lcd.setCursor(0, 0);
  if (uid_hex == KEY_ABIERTO) {
    lcd.print("ABIERTO");
    Serial.println("✅ Access: ALLOWED");
    lockDoor(false);  // Unlock door
    playMelody();
  } else if (uid_hex == KEY_DENEGADO) {
    lcd.print("ACCESO DENEGADO");
    Serial.println("❌ Access: DENIED");
    playMotionAlert();
  } else {
    lcd.print("NO AUTORIZADO");
    Serial.println("❌ Access: NOT AUTHORIZED");
    playMotionAlert();
  }
  
  mfrc522.PICC_HaltA();
  mfrc522.PCD_StopCrypto1();
  
  delay(2000);
  lcd.clear();
  lcd.setCursor(0, 0);
  lcd.print("IP:");
  lcd.setCursor(0, 1);
  lcd.print(WiFi.localIP());
  
  sendState();
}

void updateLCD() {
  lcd.clear();
  lcd.setCursor(0, 0);
  lcd.print("T:");
  lcd.print(t);
  lcd.print("C H:");
  lcd.print(h);
  lcd.print("%");
  
  lcd.setCursor(0, 1);
  if (state.fanEnabled) lcd.print("FAN ");
  if (!state.doorLocked) lcd.print("OPEN ");
}

void sendState() {
  DynamicJsonDocument doc(1024);
  
  doc["fan"] = state.fanEnabled;
  doc["yellow_led"] = state.yellowLedEnabled;
  doc["led_brightness"] = state.ledBrightness;
  doc["temperature"] = state.temperature;
  doc["humidity"] = state.humidity;
  doc["water_level"] = state.waterLevel;
  doc["gas_level"] = state.gasLevel;
  doc["motion_detected"] = state.motionDetected;
  doc["door_locked"] = state.doorLocked;
  doc["rfid_card"] = state.lastRFIDCard;
  
  String output;
  serializeJson(doc, output);
  
  webSocket.sendTXT(output);
}

void colorWipe(uint32_t color, int wait) {
  for(int i=0; i<strip.numPixels(); i++) {
    strip.setPixelColor(i, color);
    strip.show();
    delay(wait);
  }
}

void playTechIntro() {
  tone(BUZZER_PIN, NOTE_C5, 200); delay(200);
  tone(BUZZER_PIN, NOTE_E5, 200); delay(200);
  tone(BUZZER_PIN, NOTE_G5, 200); delay(200);
  tone(BUZZER_PIN, NOTE_C6, 350); delay(350);
  delay(100);
  tone(BUZZER_PIN, NOTE_A5, 200); delay(200);
  tone(BUZZER_PIN, NOTE_B5, 200); delay(200);
  tone(BUZZER_PIN, NOTE_E6, 400); delay(400);
  noTone(BUZZER_PIN);
}

String uidToHexString(const byte *buf, byte len) {
  String s;
  for (byte i = 0; i < len; i++) {
    if (buf[i] < 0x10) s += '0';
    s += String(buf[i], HEX);
  }
  s.toUpperCase();
  return s;
}

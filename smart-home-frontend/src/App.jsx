import React, { useState, useEffect } from 'react';
import { Wind, Lightbulb, Volume2, Lock, Droplets, Flame, AlertCircle, Thermometer, Cloud, Wifi, WifiOff, Palette, Moon } from 'lucide-react';

export default function App() {
  const [connected, setConnected] = useState(false);
  const [ws, setWs] = useState(null);
  const [state, setState] = useState({
    fan: false,
    yellow_led: false,
    led_brightness: 100,
    temperature: 0.0,
    humidity: 0.0,
    water_level: 0,
    gas_level: 0,
    motion_detected: false,
    door_locked: true,
    rfid_card: '',
  });
  const [selectedColor, setSelectedColor] = useState('#FF6B6B');

  useEffect(() => {
    connectWebSocket();
    return () => {
      if (ws) ws.close();
    };
  }, []);

  const connectWebSocket = () => {
    const socket = new WebSocket(`ws://localhost:3000/ws`);
    
    socket.onopen = () => {
      console.log('Connected to Smart Home Backend');
      setConnected(true);
    };

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        // Only update state if this is NOT a command (commands have 'action' property)
        if (!data.action) {
          setState(prevState => ({
            ...prevState,
            ...data
          }));
        }
      } catch (e) {
        console.error('Failed to parse message:', e);
      }
    };

    socket.onclose = () => {
      console.log('Disconnected from Smart Home');
      setConnected(false);
      setTimeout(() => connectWebSocket(), 3000);
    };

    socket.onerror = (error) => {
      console.error('WebSocket error:', error);
    };

    setWs(socket);
  };

  const sendCommand = (command) => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      console.log('Sending command:', command);
      ws.send(JSON.stringify(command));
    } else {
      alert('WebSocket not connected');
    }
  };

  const toggleFan = () => {
    sendCommand({ action: 'fan', value: !state.fan });
  };

  const toggleYellowLed = () => {
    sendCommand({ action: 'yellow_led', value: !state.yellow_led });
  };

  const turnOffLED = () => {
    sendCommand({ action: 'neopixel_off' });
  };

  const toggleDoor = () => {
    sendCommand({ action: 'lock', value: !state.door_locked });
  };

  const handleColorChange = (color) => {
    setSelectedColor(color);
    const rgb = hexToRgb(color);
    sendCommand({ action: 'neopixel_color', r: rgb.r, g: rgb.g, b: rgb.b });
  };

  const handleBrightnessChange = (brightness) => {
    sendCommand({ action: 'neopixel_brightness', brightness });
  };

  const playMelody = () => {
    sendCommand({ action: 'play_melody' });
  };

  const playTone = (freq, duration) => {
    sendCommand({ action: 'buzzer', frequency: freq, duration });
  };

  const hexToRgb = (hex) => {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? {
      r: parseInt(result[1], 16),
      g: parseInt(result[2], 16),
      b: parseInt(result[3], 16),
    } : { r: 0, g: 0, b: 0 };
  };

  const getGasStatus = () => {
    if (state.gas_level < 30) return { text: 'Good', color: '#10b981', bg: '#dcfce7' };
    if (state.gas_level < 70) return { text: 'Warning', color: '#f59e0b', bg: '#fef3c7' };
    return { text: 'Danger', color: '#ef4444', bg: '#fee2e2' };
  };

  const gasStatus = getGasStatus();

  const containerStyle = {
    minHeight: '100vh',
    background: 'linear-gradient(135deg, #1e293b via #0f172a to #1e293b)',
    padding: '32px',
    color: '#e2e8f0',
    fontFamily: 'system-ui, -apple-system, sans-serif',
  };

  const headerStyle = {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '30px',
    flexWrap: 'wrap',
    gap: '20px',
  };

  const titleStyle = {
    fontSize: '32px',
    fontWeight: 'bold',
    color: '#fff',
    margin: 0,
  };

  const subtitleStyle = {
    color: '#94a3b8',
    fontSize: '14px',
    margin: 0,
  };

  const statusBadgeStyle = {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    padding: '10px 20px',
    borderRadius: '8px',
    fontWeight: '600',
    background: connected ? '#16a34a' : '#dc2626',
    color: '#fff',
  };

  const cardStyle = {
    background: 'linear-gradient(135deg, #334155 to #1e293b)',
    border: '1px solid #475569',
    borderRadius: '12px',
    padding: '24px',
    marginBottom: '20px',
    transition: 'all 0.3s ease',
  };

  const buttonStyle = (isActive, color = 'cyan') => ({
    width: '100%',
    padding: '12px',
    borderRadius: '8px',
    fontWeight: '600',
    border: 'none',
    cursor: 'pointer',
    fontSize: '16px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    transition: 'all 0.3s ease',
    marginBottom: '10px',
    background: isActive 
      ? color === 'cyan' ? 'linear-gradient(135deg, #06b6d4 to #0891b2)' 
      : color === 'red' ? 'linear-gradient(135deg, #ef4444 to #dc2626)'
      : color === 'green' ? 'linear-gradient(135deg, #10b981 to #059669)'
      : color === 'purple' ? 'linear-gradient(135deg, #a855f7 to #9333ea)'
      : color === 'indigo' ? 'linear-gradient(135deg, #6366f1 to #4f46e5)'
      : color === 'gray' ? 'linear-gradient(135deg, #6b7280 to #4b5563)'
      : '#475569'
      : '#475569',
    color: isActive ? '#fff' : '#cbd5e1',
    boxShadow: isActive ? `0 0 20px ${color === 'cyan' ? 'rgba(6, 182, 212, 0.5)' : 'rgba(0,0,0,0.3)'}` : 'none',
  });

  const gridStyle = {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(350px, 1fr))',
    gap: '20px',
    marginBottom: '20px',
    maxWidth: '1200px',
    margin: '0 auto 20px',
  };

  const colorGridStyle = {
    display: 'grid',
    gridTemplateColumns: 'repeat(4, 1fr)',
    gap: '8px',
    marginBottom: '15px',
  };

  const colorButtonStyle = (color, isSelected) => ({
    width: '100%',
    aspectRatio: '1',
    borderRadius: '8px',
    backgroundColor: color,
    border: isSelected ? '3px solid white' : '3px solid transparent',
    cursor: 'pointer',
    transition: 'all 0.2s ease',
    transform: isSelected ? 'scale(1.1)' : 'scale(1)',
    boxShadow: isSelected ? '0 0 10px rgba(255, 255, 255, 0.5)' : 'none',
  });

  const rangeStyle = {
    width: '100%',
    height: '6px',
    borderRadius: '3px',
    background: '#1e293b',
    outline: 'none',
    cursor: 'pointer',
    accentColor: '#06b6d4',
  };

  const sensorBoxStyle = {
    background: '#1e293b',
    padding: '12px',
    borderRadius: '8px',
    border: '1px solid #475569',
    marginBottom: '10px',
  };

  const sensorLabelStyle = {
    color: '#94a3b8',
    fontSize: '12px',
    marginBottom: '5px',
  };

  const sensorValueStyle = {
    fontSize: '24px',
    fontWeight: 'bold',
    color: '#06b6d4',
  };

  const progressBarStyle = {
    width: '100%',
    height: '8px',
    background: '#1e293b',
    borderRadius: '4px',
    overflow: 'hidden',
    marginTop: '5px',
  };

  const progressFillStyle = (percent, color = '#06b6d4') => ({
    height: '100%',
    background: color,
    width: `${percent}%`,
    transition: 'width 0.3s ease',
  });

  return (
    <div style={containerStyle}>
      <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
        {/* Header */}
        <div style={headerStyle}>
          <div>
            <h1 style={titleStyle}>🏠 Smart Home Control</h1>
            <p style={subtitleStyle}>IoT House Management System</p>
          </div>
          <div style={statusBadgeStyle}>
            {connected ? (
              <>
                <Wifi size={20} />
                <span>Connected</span>
              </>
            ) : (
              <>
                <WifiOff size={20} />
                <span>Disconnected</span>
              </>
            )}
          </div>
        </div>

        {/* Grid Layout */}
        <div style={gridStyle}>
          {/* Climate Control */}
          <div style={cardStyle}>
            <h2 style={{ fontSize: '18px', fontWeight: 'bold', color: '#fff', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Thermometer size={24} /> Climate Control
            </h2>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
              <div style={sensorBoxStyle}>
                <div style={sensorLabelStyle}>Temperature</div>
                <div style={sensorValueStyle}>{(state.temperature || 0).toFixed(1)}°C</div>
              </div>
              <div style={sensorBoxStyle}>
                <div style={sensorLabelStyle}>Humidity</div>
                <div style={sensorValueStyle}>{(state.humidity || 0).toFixed(1)}%</div>
              </div>
            </div>
            <button onClick={toggleFan} style={buttonStyle(state.fan, 'cyan')}>
              <Wind size={20} /> Fan {state.fan ? 'ON' : 'OFF'}
            </button>
          </div>

          {/* Security */}
          <div style={cardStyle}>
            <h2 style={{ fontSize: '18px', fontWeight: 'bold', color: '#fff', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Lock size={24} /> Security
            </h2>
            <div style={sensorBoxStyle}>
              <div style={sensorLabelStyle}>Door Status</div>
              <div style={{ fontSize: '20px', fontWeight: 'bold', color: state.door_locked ? '#f87171' : '#86efac' }}>
                {state.door_locked ? '🔒 LOCKED' : '🔓 UNLOCKED'}
              </div>
              {state.rfid_card && <div style={{ fontSize: '12px', color: '#94a3b8', marginTop: '8px' }}>Last Card: {state.rfid_card}</div>}
            </div>
            <button onClick={toggleDoor} style={buttonStyle(true, state.door_locked ? 'red' : 'green')}>
              {state.door_locked ? '🔓 Unlock Door' : '🔒 Lock Door'}
            </button>
            {state.motion_detected && (
              <div style={{ marginTop: '15px', background: 'rgba(220, 38, 38, 0.2)', border: '1px solid #dc2626', borderRadius: '8px', padding: '12px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <AlertCircle size={20} style={{ color: '#ef4444', animation: 'pulse 2s infinite' }} />
                <span style={{ color: '#fca5a5', fontWeight: '600' }}>Motion Detected!</span>
              </div>
            )}
          </div>
        </div>

        <div style={gridStyle}>
          {/* Lighting */}
          <div style={cardStyle}>
            <h2 style={{ fontSize: '18px', fontWeight: 'bold', color: '#fff', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Lightbulb size={24} /> Lighting
            </h2>
            <button onClick={toggleYellowLed} style={buttonStyle(state.yellow_led, 'cyan')}>
              <Lightbulb size={20} /> Yellow LED {state.yellow_led ? 'ON' : 'OFF'}
            </button>

            <div style={sensorBoxStyle}>
              <div style={sensorLabelStyle}>RGB LED Color</div>
              <div style={colorGridStyle}>
                {['#FF6B6B', '#4ECDC4', '#FFE66D', '#95E1D3', '#C7CEEA', '#FF6B9D', '#FFA502', '#5FD068'].map((color) => (
                  <button
                    key={color}
                    onClick={() => handleColorChange(color)}
                    style={colorButtonStyle(color, selectedColor === color)}
                  />
                ))}
              </div>
            </div>

            <div style={sensorBoxStyle}>
              <div style={sensorLabelStyle}>Brightness: {Math.round((state.led_brightness / 255) * 100)}%</div>
              <input
                type="range"
                min="0"
                max="255"
                value={state.led_brightness}
                onChange={(e) => handleBrightnessChange(parseInt(e.target.value))}
                style={rangeStyle}
              />
            </div>

            <button onClick={turnOffLED} style={buttonStyle(false, 'gray')}>
              <Moon size={20} /> Turn Off RGB LED
            </button>
          </div>

          {/* Audio & Sensors */}
          <div style={cardStyle}>
            <h2 style={{ fontSize: '18px', fontWeight: 'bold', color: '#fff', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Volume2 size={24} /> Audio & Sensors
            </h2>
            <button onClick={playMelody} style={buttonStyle(true, 'purple')}>
              <Volume2 size={20} /> Play Melody
            </button>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '15px' }}>
              <button onClick={() => playTone(523, 200)} style={{ ...buttonStyle(false), background: '#667eea', color: '#fff' }}>
                🎵 Low Tone
              </button>
              <button onClick={() => playTone(1047, 200)} style={{ ...buttonStyle(false), background: '#667eea', color: '#fff' }}>
                🎵 High Tone
              </button>
            </div>

            <div style={{ ...sensorBoxStyle, background: gasStatus.bg }}>
              <div style={sensorLabelStyle}>Gas Level</div>
              <div style={sensorValueStyle}>{state.gas_level || 0}%</div>
              <div style={progressBarStyle}>
                <div style={progressFillStyle(state.gas_level || 0, (state.gas_level || 0) < 30 ? '#10b981' : (state.gas_level || 0) < 70 ? '#f59e0b' : '#ef4444')} />
              </div>
            </div>

            <div style={sensorBoxStyle}>
              <div style={sensorLabelStyle}>Water Level</div>
              <div style={sensorValueStyle}>{state.water_level || 0}%</div>
              <div style={progressBarStyle}>
                <div style={progressFillStyle(state.water_level || 0, '#3b82f6')} />
              </div>
            </div>
          </div>
        </div>

        {/* Color Cycling Control */}
        <div style={gridStyle}>
          <div style={cardStyle}>
            <h2 style={{ fontSize: '18px', fontWeight: 'bold', color: '#fff', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Palette size={24} /> Quick Controls
            </h2>
            <p style={{ color: '#cbd5e1', fontSize: '14px', marginBottom: '16px' }}>
              Button 1: Toggle Fan | Button 2: Cycle LED Colors
            </p>
            <div style={{ background: '#1e293b', padding: '16px', borderRadius: '8px', border: '2px dashed #475569' }}>
              <div style={{ color: '#94a3b8', textAlign: 'center' }}>
                <div style={{ fontSize: '12px', marginBottom: '8px' }}>Available Colors</div>
                <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', flexWrap: 'wrap' }}>
                  {['🔴 Red', '🔵 Teal', '🟡 Yellow', '💚 Mint', '💜 Lavender', '🩷 Pink', '🟠 Orange', '💚 Green'].map((color, idx) => (
                    <div key={idx} style={{ fontSize: '14px', fontWeight: '600' }}>{color}</div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div style={{ textAlign: 'center', color: '#64748b', fontSize: '14px', marginTop: '40px' }}>
          <p>Smart Home IoT System • Connected via Backend Server</p>
          <p style={{ fontSize: '12px', color: '#475569' }}>Window motor disabled</p>
        </div>
      </div>
    </div>
  );
}
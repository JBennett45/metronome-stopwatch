import { useState, useEffect, useRef } from 'react';
import { Play, Pause, RotateCcw } from 'lucide-react';

export default function App() {
  const [bpm, setBpm] = useState(120);
  const [isPlaying, setIsPlaying] = useState(false);
  const [timeLimit, setTimeLimit] = useState(5); // in minutes
  const [timeRemaining, setTimeRemaining] = useState(5 * 60); // in seconds
  const [sessionComplete, setSessionComplete] = useState(false);
  const [soundType, setSoundType] = useState<'click' | 'woodblock' | 'cowbell' | 'digital' | 'snare'>('click');
  const [beatFlash, setBeatFlash] = useState(false);
  const [showVisual, setShowVisual] = useState(true);
  
  const audioContextRef = useRef<AudioContext | null>(null);
  const nextNoteTimeRef = useRef(0);
  const timerIdRef = useRef<number | null>(null);
  const countdownIntervalRef = useRef<number | null>(null);
  const currentBeatRef = useRef(0);

  // Initialize audio context
  useEffect(() => {
    audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    return () => {
      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
    };
  }, []);

  // Play click sound
  const playClick = (time: number) => {
    if (!audioContextRef.current) return;
    
    const context = audioContextRef.current;
    const oscillator = context.createOscillator();
    const gainNode = context.createGain();
    
    oscillator.connect(gainNode);
    gainNode.connect(context.destination);
    
    // Different sound types
    switch (soundType) {
      case 'click':
        oscillator.frequency.value = 1000;
        gainNode.gain.value = 0.3;
        oscillator.start(time);
        oscillator.stop(time + 0.05);
        break;
      
      case 'woodblock':
        oscillator.frequency.value = 800;
        oscillator.type = 'triangle';
        gainNode.gain.setValueAtTime(0.4, time);
        gainNode.gain.exponentialRampToValueAtTime(0.01, time + 0.1);
        oscillator.start(time);
        oscillator.stop(time + 0.1);
        break;
      
      case 'cowbell':
        oscillator.frequency.value = 540;
        oscillator.type = 'square';
        gainNode.gain.setValueAtTime(0.3, time);
        gainNode.gain.exponentialRampToValueAtTime(0.01, time + 0.15);
        oscillator.start(time);
        oscillator.stop(time + 0.15);
        break;
      
      case 'digital':
        oscillator.frequency.value = 1200;
        oscillator.type = 'square';
        gainNode.gain.value = 0.2;
        oscillator.start(time);
        oscillator.stop(time + 0.03);
        break;
      
      case 'snare':
        // Create white noise for snare
        const bufferSize = context.sampleRate * 0.1;
        const buffer = context.createBuffer(1, bufferSize, context.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        const noise = context.createBufferSource();
        noise.buffer = buffer;
        const noiseGain = context.createGain();
        noise.connect(noiseGain);
        noiseGain.connect(context.destination);
        noiseGain.gain.setValueAtTime(0.3, time);
        noiseGain.gain.exponentialRampToValueAtTime(0.01, time + 0.08);
        noise.start(time);
        noise.stop(time + 0.08);
        // Don't use the oscillator for snare
        oscillator.disconnect();
        return;
    }
  };

  // Schedule next note
  const scheduleNote = (time: number) => {
    if (!audioContextRef.current) return;
    
    playClick(time);
    
    // Trigger visual flash
    const now = audioContextRef.current.currentTime;
    const timeDiff = (time - now) * 1000; // Convert to milliseconds
    
    setTimeout(() => {
      setBeatFlash(true);
      setTimeout(() => setBeatFlash(false), 100);
    }, Math.max(0, timeDiff));
  };

  // Scheduler
  const scheduler = () => {
    if (!audioContextRef.current) return;
    
    const scheduleAheadTime = 0.1;
    const secondsPerBeat = 60.0 / bpm;
    
    while (nextNoteTimeRef.current < audioContextRef.current.currentTime + scheduleAheadTime) {
      scheduleNote(nextNoteTimeRef.current);
      nextNoteTimeRef.current += secondsPerBeat;
    }
    
    timerIdRef.current = window.setTimeout(scheduler, 25);
  };

  // Countdown timer
  useEffect(() => {
    if (isPlaying && !sessionComplete) {
      countdownIntervalRef.current = window.setInterval(() => {
        setTimeRemaining((prev) => {
          if (prev <= 1) {
            // Session complete
            setIsPlaying(false);
            setSessionComplete(true);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
        countdownIntervalRef.current = null;
      }
    }

    return () => {
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
      }
    };
  }, [isPlaying, sessionComplete]);

  // Metronome control
  useEffect(() => {
    if (isPlaying && !sessionComplete) {
      if (audioContextRef.current) {
        // Add a 1-second delay before starting the metronome
        const startDelay = setTimeout(() => {
          if (audioContextRef.current) {
            nextNoteTimeRef.current = audioContextRef.current.currentTime;
            scheduler();
          }
        }, 1000);

        return () => {
          clearTimeout(startDelay);
          if (timerIdRef.current) {
            clearTimeout(timerIdRef.current);
            timerIdRef.current = null;
          }
        };
      }
    } else {
      if (timerIdRef.current) {
        clearTimeout(timerIdRef.current);
        timerIdRef.current = null;
      }
    }

    return () => {
      if (timerIdRef.current) {
        clearTimeout(timerIdRef.current);
      }
    };
  }, [isPlaying, sessionComplete, bpm]);

  const handlePlayPause = () => {
    if (sessionComplete) return;
    setIsPlaying(!isPlaying);
  };

  const handleReset = () => {
    setIsPlaying(false);
    setSessionComplete(false);
    setTimeRemaining(timeLimit * 60);
  };

  const handleTimeLimitChange = (newLimit: number) => {
    setTimeLimit(newLimit);
    if (!isPlaying) {
      setTimeRemaining(newLimit * 60);
      setSessionComplete(false);
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="size-full flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100 p-4">
      <div className="bg-white rounded-3xl shadow-2xl p-12 max-w-md w-full mx-4">
        <h1 className="text-4xl text-center mb-8 text-gray-800">Metronome</h1>
        
        {/* Visual Beat Indicator */}
        {showVisual && (
          <div className="flex justify-center mb-6">
            <div 
              className={`w-24 h-24 rounded-full transition-all duration-100 ${
                beatFlash 
                  ? 'bg-indigo-600 scale-110 shadow-lg shadow-indigo-500/50' 
                  : 'bg-gray-200'
              }`}
            />
          </div>
        )}
        
        {/* Session Complete Message */}
        {sessionComplete && (
          <div className="mb-6 p-4 bg-green-100 border-2 border-green-500 rounded-lg text-center">
            <p className="text-green-800 font-semibold text-lg">
              🎉 Practice Session Complete!
            </p>
            <p className="text-green-700 text-sm mt-1">
              Great job! You practiced for {timeLimit} minute{timeLimit !== 1 ? 's' : ''}.
            </p>
          </div>
        )}

        {/* Timer Display */}
        <div className="text-center mb-8">
          <div className={`text-6xl font-bold mb-2 ${
            sessionComplete ? 'text-green-600' : 
            timeRemaining < 60 ? 'text-red-600' : 
            'text-gray-800'
          }`}>
            {formatTime(timeRemaining)}
          </div>
          <p className="text-gray-600">Time Remaining</p>
        </div>

        {/* BPM Control */}
        <div className="mb-8">
          <label className="block text-center text-gray-700 mb-4">
            <span className="text-5xl font-bold text-indigo-600">{bpm}</span>
            <span className="block text-sm text-gray-600 mt-1">BPM</span>
          </label>
          <div className="flex items-center gap-3 mb-2">
            <input
              type="number"
              min="40"
              max="240"
              value={bpm}
              onChange={(e) => {
                const value = Number(e.target.value);
                if (value >= 40 && value <= 240) {
                  setBpm(value);
                } else if (value > 240) {
                  setBpm(240);
                } else if (value < 40 && value !== 0) {
                  setBpm(40);
                }
              }}
              disabled={isPlaying}
              className="w-24 px-3 py-2 border-2 border-gray-300 rounded-lg text-center font-semibold focus:border-indigo-500 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed"
            />
            <input
              type="range"
              min="40"
              max="240"
              value={bpm}
              onChange={(e) => setBpm(Number(e.target.value))}
              disabled={isPlaying}
              className="flex-1 h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-indigo-600 disabled:opacity-50 disabled:cursor-not-allowed"
            />
          </div>
          <div className="flex justify-between text-xs text-gray-500 mt-1 pl-28">
            <span>40</span>
            <span>240</span>
          </div>
        </div>

        {/* Time Limit Control */}
        <div className="mb-8">
          <label className="block text-center text-gray-700 mb-2">
            <span className="text-sm font-medium">Practice Duration</span>
          </label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min="1"
              max="60"
              value={timeLimit}
              onChange={(e) => handleTimeLimitChange(Number(e.target.value))}
              disabled={isPlaying}
              className="w-20 px-3 py-2 border-2 border-gray-300 rounded-lg text-center font-semibold focus:border-indigo-500 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed"
            />
            <span className="text-gray-600">minutes</span>
          </div>
        </div>

        {/* Sound Selection */}
        <div className="mb-8">
          <label className="block text-center text-gray-700 mb-2">
            <span className="text-sm font-medium">Sound Type</span>
          </label>
          <select
            value={soundType}
            onChange={(e) => setSoundType(e.target.value as any)}
            disabled={isPlaying}
            className="w-full px-4 py-2 border-2 border-gray-300 rounded-lg font-semibold text-gray-700 focus:border-indigo-500 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed bg-white"
          >
            <option value="click">Classic Click</option>
            <option value="woodblock">Wood Block</option>
            <option value="cowbell">Cowbell</option>
            <option value="digital">Digital Beep</option>
            <option value="snare">Snare</option>
          </select>
        </div>

        {/* Visual Indicator Toggle */}
        <div className="mb-8 flex items-center justify-center gap-3">
          <span className="text-sm text-gray-700 font-medium">Visual Indicator</span>
          <button
            onClick={() => setShowVisual(!showVisual)}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
              showVisual ? 'bg-indigo-600' : 'bg-gray-300'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                showVisual ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {/* Control Buttons */}
        <div className="flex gap-4">
          <button
            onClick={handlePlayPause}
            disabled={sessionComplete}
            className={`flex-1 py-4 px-6 rounded-xl font-semibold text-white transition-all flex items-center justify-center gap-2 ${
              sessionComplete
                ? 'bg-gray-400 cursor-not-allowed'
                : isPlaying
                ? 'bg-red-500 hover:bg-red-600 active:scale-95'
                : 'bg-indigo-600 hover:bg-indigo-700 active:scale-95'
            }`}
          >
            {isPlaying ? (
              <>
                <Pause className="w-6 h-6" />
                Pause
              </>
            ) : (
              <>
                <Play className="w-6 h-6" />
                Start
              </>
            )}
          </button>
          
          <button
            onClick={handleReset}
            className="py-4 px-6 rounded-xl font-semibold bg-gray-200 hover:bg-gray-300 text-gray-700 transition-all active:scale-95 flex items-center justify-center"
          >
            <RotateCcw className="w-6 h-6" />
          </button>
        </div>
      </div>
    </div>
  );
}
/* The score follows animation cues, so loading delays never advance the sound. */
function createArrivalSound(toggle) {
  let enabled = localStorage.getItem('vesper.arrival.sound') !== 'off';
  let context, master, noise, speaking = false, ended = false;
  function label() {
    toggle.setAttribute('aria-pressed', String(enabled));
    toggle.textContent = '开场音效 · ' + (enabled ? '开' : '关');
  }
  function unlock() {
    if (!enabled || ended) return;
    try {
      if (!context) {
        context = new AudioContext();
        master = context.createGain();
        master.gain.value = level();
        master.connect(context.destination);
        noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
        const samples = noise.getChannelData(0);
        for (let i=0; i<samples.length; i++) samples[i]=Math.random()*2-1;
      }
      if (context.state === 'suspended') context.resume().catch(()=>{});
    } catch { /* Visual timing stays independent of the audio device. */ }
  }
  function level() { return enabled ? (speaking ? .14 : .48) : 0; }
  function mix() {
    if (master && context.state !== 'closed') master.gain.setTargetAtTime(level(),context.currentTime,.025);
  }
  toggle.onclick = () => {
    enabled = !enabled;
    localStorage.setItem('vesper.arrival.sound',enabled?'on':'off');
    label(); unlock(); mix();
  };
  label();
  function cue(name) {
    if (!enabled || ended || !context || !master) return;
    const now=context.currentTime+.012;
    function note(start, end, length, gain, delay=0, type='sine', pan=0) {
      const t=now+delay;
      const src=context.createOscillator(), envelope=context.createGain(), stereo=context.createStereoPanner();
      src.type=type; src.frequency.setValueAtTime(start,t); src.frequency.exponentialRampToValueAtTime(end,t+length);
      envelope.gain.setValueAtTime(.0001,t);
      envelope.gain.exponentialRampToValueAtTime(gain,t+Math.min(.035,length*.18));
      envelope.gain.exponentialRampToValueAtTime(.0001,t+length);
      stereo.pan.value=pan;
      src.connect(envelope).connect(stereo).connect(master);
      src.onended=()=>{src.disconnect();envelope.disconnect();stereo.disconnect();};
      src.start(t);src.stop(t+length+.01);
    }
    function sweep(start,end,length,gain,delay=0) {
      const t=now+delay;
      const src=context.createBufferSource(), band=context.createBiquadFilter(), envelope=context.createGain(), stereo=context.createStereoPanner();
      src.buffer=noise; src.loop=true; band.type='bandpass';band.Q.value=1.2;
      band.frequency.setValueAtTime(start,t);band.frequency.exponentialRampToValueAtTime(end,t+length);
      envelope.gain.setValueAtTime(.0001,t);envelope.gain.linearRampToValueAtTime(gain,t+length*.38);
      envelope.gain.exponentialRampToValueAtTime(.0001,t+length);
      stereo.pan.setValueAtTime(-.42,t);stereo.pan.linearRampToValueAtTime(.42,t+length);
      src.connect(band).connect(envelope).connect(stereo).connect(master);
      src.onended=()=>{src.disconnect();band.disconnect();envelope.disconnect();stereo.disconnect();};
      src.start(t);src.stop(t+length+.01);
    }
    switch (name) {
      case 'request':
        note(440,440,.23,.28);note(990,1046,.34,.16,.12);
        sweep(380,2300,1.42,.31,.3);
        for (const d of [.5,.94,1.38,1.82]) note(735,710,.075,.10,d,'triangle');
        break;
      case 'granted':
        note(784,784,.32,.25);note(1046,1046,.51,.21,.105);note(1568,1568,.72,.1,.205);
        break;
      case 'assemble': sweep(1500,380,.75,.37);note(116,61,1.35,.36);sweep(330,2300,1.75,.21,.85);break;
      case 'color': sweep(680,2330,1.35,.25);note(220,330,1.3,.12);break;
      case 'close': sweep(1400,270,.78,.28);note(131,68,.78,.18);break;
    }
  }
  return {
    unlock, cue,
    voice(active) { speaking=active;mix(); },
    dispose() { ended=true;if (context && context.state !== 'closed') context.close().catch(()=>{}); }
  };
}

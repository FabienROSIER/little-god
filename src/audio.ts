let ctx: AudioContext | undefined, main: GainNode;
export function sound(on: boolean) {
  if (!ctx) {
    if (!on || typeof AudioContext === "undefined") return;
    const c = (ctx = new AudioContext());
    main = c.createGain();
    main.connect(c.destination);
    const buffer = c.createBuffer(1, c.sampleRate * 5, c.sampleRate),
      data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 0.42 - 0.21;
    const sea = c.createBufferSource(),
      low = c.createBiquadFilter(),
      wind = c.createOscillator(),
      gain = c.createGain();
    sea.buffer = buffer;
    sea.loop = true;
    low.frequency.value = 480;
    gain.gain.value = 290;
    wind.frequency.value = 0.11;
    wind.connect(gain).connect(low.frequency);
    wind.start();
    sea.connect(low).connect(main);
    sea.start();
    setInterval(() => {
      if (!document.hidden) {
        tone(
          Math.random() < 0.54 ? 1200 + Math.random() * 800 : 320,
          0.21,
          0.023,
        );
      }
    }, 3500);
  }
  main.gain.value = on ? 0.55 : 0;
  if (on) void ctx.resume();
}
export function tone(f: number, len = 0.34, vol = 0.09) {
  if (!ctx || main.gain.value === 0) return;
  const c = ctx,
    o = c.createOscillator(),
    g = c.createGain(),
    now = c.currentTime;
  o.type = f < 150 ? "triangle" : "sine";
  o.frequency.value = f;
  o.frequency.exponentialRampToValueAtTime(
    f * (f < 150 ? 0.19 : 1.55),
    now + len,
  );
  g.gain.value = vol;
  g.gain.exponentialRampToValueAtTime(0.0001, now + len);
  o.connect(g).connect(main);
  o.start();
  o.stop(now + len);
}

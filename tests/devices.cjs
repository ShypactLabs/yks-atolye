const { _electron, expect } = require("@playwright/test");
const { resolve, join } = require("node:path"),
  { mkdtemp } = require("node:fs/promises"),
  { tmpdir } = require("node:os");
(async () => {
  const real = process.argv.includes("--hardware"),
    wav = process.env.LEAF_WAV;
  if (!real && !wav) throw Error("Provide LEAF_WAV or --hardware");
  const profile = await mkdtemp(join(tmpdir(), "leaf-mic-"));
  const app = await _electron.launch({
    args: [
      resolve("."),
      "--user-data-dir=" + profile,
      ...(real
        ? []
        : [
            "--use-fake-device-for-media-stream",
            "--use-file-for-fake-audio-capture=" + wav,
          ]),
    ],
  });
  try {
    const p = await app.firstWindow();
    p.setDefaultTimeout(15000);
    await p
      .frameLocator(".stitch-workspace iframe")
      .locator("#home-todo-input")
      .waitFor();
    await app.evaluate(
      ({ dialog }) => (dialog.showMessageBox = async () => ({ response: 1 })),
    );
    if (real) {
      const metrics = await p.evaluate(async () => {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: false,
        });
        const ctx = new AudioContext(),
          track = stream.getAudioTracks()[0];
        try {
          await ctx.resume();
          const meter = ctx.createAnalyser();
          ctx.createMediaStreamSource(stream).connect(meter);
          const data = new Float32Array(2048);
          let peak = 0;
          for (let i = 0; i < 24; i++) {
            await new Promise((r) => setTimeout(r, 75));
            meter.getFloatTimeDomainData(data);
            for (const v of data) peak = Math.max(peak, Math.abs(v));
          }
          return {
            state: track.readyState,
            muted: track.muted,
            peak,
            rate: track.getSettings().sampleRate,
          };
        } finally {
          track.stop();
          await ctx.close();
        }
      });
      console.log(metrics);
      expect(metrics.state).toBe("live");
      return;
    }
    await p.keyboard.press("Control+n");
    await p.getByRole("button", { name: "Defteri aç", exact: true }).click();
    await p.locator(".live-layer").waitFor();
    await p.locator(".leaf-tabs").getByText("Defter").click();
    await p.locator(".yks-tabs").getByText("Ses", { exact: true }).click();
    const voice = p.locator(".voice-card");
    await voice.waitFor();
    console.log((await voice.innerText()).slice(0, 140));
    if (await voice.getByText("Dinle · F8").count())
      await voice.getByText("Dinle · F8").click();
    await expect(voice.locator("h3")).toHaveText("Dinliyor", {
      timeout: 65000,
    });
    const tools = new Set();
    const seen = new Set();
    for (let i = 0; i < 55; i++) {
      tools.add(await p.locator(".live-layer").getAttribute("class"));
      const heard = await p
        .locator(".heard-text")
        .first()
        .textContent({ timeout: 300 })
        .catch(() => "");
      if (heard && !seen.has(heard)) {
        seen.add(heard);
        console.log(heard);
      }
      await p.waitForTimeout(300);
    }
    await voice.getByText("Durdur").click();
    await expect(voice.locator("h3")).toHaveText("Kapalı");
    expect([...seen].join(" ")).toMatch(/kalem/i);
    console.log([...tools]);
    expect([...tools].join(" ")).toContain("cursor-eraser");
    expect([...tools].join(" ")).not.toContain("cursor-line");
  } finally {
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

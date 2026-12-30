import Foundation
import UIKit
import AVFoundation
import MediaPlayer
import Capacitor

/// cloud_49 T14 (A-222, A-225 (2)): read aloud on iPhone - `AVSpeechSynthesizer.write(_:toBufferCallback:)` per paragraph -> ONE `AVAudioEngine`
/// + `AVAudioPlayerNode` with an active `.playback` / `.spokenAudio` session (`audio` in UIBackgroundModes), so the reading goes on when the screen
/// locks - there is NO direct speak path (Apple forum 849627: it pauses on lock). Now Playing + the remote commands (play / pause / previous /
/// next paragraph); an interruption (a call) pauses and resumes only when the system says `.shouldResume`; headphones out = pause. The text's
/// language only (uk-UA / ru-RU / en-GB): no voice of it = `hasVoice` false (the app says so; never another language's voice).
@objc(InokSpeechPlugin)
public class InokSpeechPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "InokSpeechPlugin"
    public let jsName = "InokSpeech"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pause", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "resume", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "seek", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setRate", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "hasVoice", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "record", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "voices", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sample", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setVoice", returnType: CAPPluginReturnPromise),
    ]

    private let synth = AVSpeechSynthesizer()
    private let recSynth = AVSpeechSynthesizer() // T16 test recordings only
    private var engine = AVAudioEngine() // built anew only after the system's audio service was reset (A-308 I3)
    private var player = AVAudioPlayerNode()
    private var linked: AVAudioFormat?
    private var paras: [String] = []
    private var index = 0
    private var lang = "uk"
    private var rate: Float = 1
    private var title = ""
    private var appName = ""
    private var playing = false
    private var pausedByInterruption = false
    private var gen = 0
    private var scheduled = 0
    private var played = 0
    private var written = false
    /// A-308: the buffers of this paragraph are lost (another output, the audio service reset, an engine that did not start): ▶ says it anew
    private var again = false
    private var commandsOn = false
    /// A-249 (4): the chosen voice's identifier (nil = the language's default)
    private var chosen: String?
    private let sampler = AVSpeechSynthesizer() // «Прослухати» (a direct speak: the sheet is open, the app in front)

    override public func load() {
        engine.attach(player)
        let nc = NotificationCenter.default
        nc.addObserver(self, selector: #selector(interrupted(_:)), name: AVAudioSession.interruptionNotification, object: nil)
        nc.addObserver(self, selector: #selector(routeChanged(_:)), name: AVAudioSession.routeChangeNotification, object: nil)
        nc.addObserver(self, selector: #selector(outputChanged(_:)), name: .AVAudioEngineConfigurationChange, object: nil)
        nc.addObserver(self, selector: #selector(audioReset), name: AVAudioSession.mediaServicesWereResetNotification, object: nil)
    }

    private static func bcp(_ l: String) -> String { l == "en" ? "en-GB" : (l == "ru" ? "ru-RU" : "uk-UA") }
    private func voice(_ l: String) -> AVSpeechSynthesisVoice? {
        if let id = chosen, let v = AVSpeechSynthesisVoice(identifier: id), v.language.lowercased().hasPrefix(l) { return v }
        if let v = AVSpeechSynthesisVoice(language: Self.bcp(l)) { return v }
        return AVSpeechSynthesisVoice.speechVoices().first { $0.language.lowercased().hasPrefix(l) }
    }

    private func tell(_ state: String) { notifyListeners("state", data: ["state": state, "index": index]) }

    // MARK: the engine
    /// start the engine and the player only when the player has an output (else AVAudioEngine throws an uncatchable exception)
    private func startIfLinked() {
        guard linked != nil else { return }
        if !engine.isRunning {
            do { try engine.start() } catch { // A-308 I2: never «playing» in silence
                CAPLog.print("InokSpeech the engine did not start: \(error.localizedDescription)")
                if playing { playing = false; again = true; nowPlaying(); tell("paused") }
                return
            }
        }
        if playing && !player.isPlaying { player.play() }
    }

    private func say() {
        guard index < paras.count else { return }
        gen += 1; let my = gen
        scheduled = 0; played = 0; written = false; again = false
        player.stop()
        synth.stopSpeaking(at: .immediate)
        let u = AVSpeechUtterance(string: paras[index])
        u.voice = voice(lang)
        u.rate = min(AVSpeechUtteranceMaximumSpeechRate, max(AVSpeechUtteranceMinimumSpeechRate, AVSpeechUtteranceDefaultSpeechRate * rate))
        synth.write(u) { [weak self] buffer in
            DispatchQueue.main.async {
                guard let self = self, my == self.gen else { return }
                guard let pcm = buffer as? AVAudioPCMBuffer, pcm.frameLength > 0 else { self.written = true; self.checkDone(my); return }
                if self.linked == nil || self.linked! != pcm.format {
                    self.engine.disconnectNodeOutput(self.player)
                    self.engine.connect(self.player, to: self.engine.mainMixerNode, format: pcm.format)
                    self.linked = pcm.format
                }
                self.scheduled += 1
                self.player.scheduleBuffer(pcm, completionCallbackType: .dataPlayedBack) { _ in
                    DispatchQueue.main.async { guard my == self.gen else { return }; self.played += 1; self.checkDone(my) }
                }
                self.startIfLinked()
            }
        }
        // the engine starts only once the player is connected (the first buffer): AVAudioEngine.start() on an empty graph raises an
        // Objective-C exception («inputNode != nullptr || outputNode != nullptr») that `try?` cannot catch (mirror ios 49128667939)
        startIfLinked()
        nowPlaying()
        if !again { tell(playing ? "playing" : "paused") } // an engine that did not start has said «paused» already
    }

    private func checkDone(_ my: Int) {
        guard my == gen, written, played >= scheduled else { return }
        if index + 1 < paras.count { index += 1; say() }
        else { playing = false; gen += 1; player.stop(); nowPlaying(); tell("ended"); finish() }
    }

    private func activate() {
        let s = AVAudioSession.sharedInstance()
        try? s.setCategory(.playback, mode: .spokenAudio, options: [])
        try? s.setActive(true)
        if !commandsOn { commands(); commandsOn = true }
    }
    private func finish() {
        MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }

    private func nowPlaying() {
        guard !paras.isEmpty else { return }
        MPNowPlayingInfoCenter.default().nowPlayingInfo = [
            MPMediaItemPropertyTitle: title, MPMediaItemPropertyArtist: appName,
            MPNowPlayingInfoPropertyPlaybackRate: playing ? 1.0 : 0.0,
            MPNowPlayingInfoPropertyPlaybackQueueIndex: index, MPNowPlayingInfoPropertyPlaybackQueueCount: paras.count,
        ]
    }

    private func commands() {
        let c = MPRemoteCommandCenter.shared()
        c.playCommand.addTarget { [weak self] _ in self?.doResume(); return .success }
        c.pauseCommand.addTarget { [weak self] _ in self?.doPause(); return .success }
        c.togglePlayPauseCommand.addTarget { [weak self] _ in guard let s = self else { return .commandFailed }; s.playing ? s.doPause() : s.doResume(); return .success }
        c.nextTrackCommand.addTarget { [weak self] _ in guard let s = self else { return .commandFailed }; s.doSeek(s.index + 1); return .success }
        c.previousTrackCommand.addTarget { [weak self] _ in guard let s = self else { return .commandFailed }; s.doSeek(s.index - 1); return .success }
    }

    /// the person's own pause also ends the wait for the end of a call: the voice never starts again by itself (A-308)
    private func doPause() { pausedByInterruption = false; guard playing else { return }; playing = false; player.pause(); nowPlaying(); tell("paused") }
    private func doResume() {
        guard !playing, !paras.isEmpty else { return }
        activate(); playing = true
        if !again && (scheduled > played || !written) { startIfLinked(); if !again { nowPlaying(); tell("playing") } } else { say() }
    }
    private func doSeek(_ i: Int) { guard !paras.isEmpty else { return }; index = max(0, min(i, paras.count - 1)); playing = true; activate(); say() }
    private func doStop() { playing = false; gen += 1; synth.stopSpeaking(at: .immediate); player.stop(); paras = []; index = 0; tell("stopped"); finish() }

    // MARK: the system
    @objc private func interrupted(_ n: Notification) {
        guard let raw = n.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt, let type = AVAudioSession.InterruptionType(rawValue: raw) else { return }
        DispatchQueue.main.async {
            if type == .began { if self.playing { self.doPause(); self.pausedByInterruption = true } }
            else {
                let opts = (n.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt).map { AVAudioSession.InterruptionOptions(rawValue: $0) } ?? []
                if self.pausedByInterruption && opts.contains(.shouldResume) { self.doResume() } // the system says resume - never on our own
                self.pausedByInterruption = false
            }
        }
    }
    @objc private func routeChanged(_ n: Notification) {
        guard let raw = n.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt, let r = AVAudioSession.RouteChangeReason(rawValue: raw) else { return }
        if r == .oldDeviceUnavailable { DispatchQueue.main.async { self.doPause() } } // headphones out
    }

    /// A-308 I1: another output (headphones, a car) with another rate or channel count stops the engine and drops its buffers - the same paragraph anew
    @objc private func outputChanged(_ n: Notification) {
        DispatchQueue.main.async {
            guard (n.object as? AVAudioEngine) === self.engine, !self.paras.isEmpty, !self.engine.isRunning else { return }
            CAPLog.print("InokSpeech the output changed: paragraph \(self.index) \(self.playing ? "said anew" : "waits")")
            if self.playing { self.say() } else { self.again = true }
        }
    }
    /// A-308 I3: the system's audio service was reset - the engine and the player are dead: new ones, paused, ▶ says the paragraph anew
    @objc private func audioReset() {
        DispatchQueue.main.async {
            self.gen += 1; self.synth.stopSpeaking(at: .immediate)
            self.engine = AVAudioEngine(); self.player = AVAudioPlayerNode(); self.engine.attach(self.player); self.linked = nil
            guard !self.paras.isEmpty else { return }
            self.again = true
            if self.playing { self.playing = false; self.nowPlaying(); self.tell("paused") }
        }
    }

    // MARK: the calls
    @objc func start(_ call: CAPPluginCall) {
        let ps = (call.getArray("paras") as? [String]) ?? []
        guard !ps.isEmpty else { call.reject("no text"); return }
        DispatchQueue.main.async {
            self.paras = ps
            self.index = max(0, min(call.getInt("index") ?? 0, ps.count - 1))
            self.lang = call.getString("lang") ?? "uk"
            self.rate = call.getFloat("rate") ?? 1
            self.title = call.getString("title") ?? ""
            self.appName = call.getObject("words")?["app"] as? String ?? ""
            // A-249 (4): the chosen voice; gone from the phone = the language's default + «missing» (the app clears the stored pick)
            let want = call.getObject("voice")?["id"] as? String
            let ok = want == nil || AVSpeechSynthesisVoice.speechVoices().contains { $0.identifier == want } // cloud_50: iOS 18 answers a voice object for ANY id
            self.chosen = ok ? want : nil
            self.activate()
            self.playing = true
            self.say()
            CAPLog.print("InokSpeech start voice=\(want ?? "default") ok=\(ok) now=\(self.voice(self.lang)?.identifier ?? "none")")
            call.resolve(["voice": ok ? "ok" : "missing"])
        }
    }
    /// A-249 (3): Apple's voices of the language - never novelty voices (iOS 17+ trait; iOS 15-16 their `com.apple.speech.synthesis.voice.`
    /// identifiers) nor Personal Voice; quality «enhanced» / «premium» (premium exists from iOS 16)
    static func listed(_ l: String) -> [AVSpeechSynthesisVoice] {
        AVSpeechSynthesisVoice.speechVoices().filter { v in
            guard v.language.lowercased().hasPrefix(l) else { return false }
            if #available(iOS 17.0, *) { if v.voiceTraits.contains(.isNoveltyVoice) || v.voiceTraits.contains(.isPersonalVoice) { return false } }
            return !v.identifier.hasPrefix("com.apple.speech.synthesis.voice.")
        }
    }
    @objc func voices(_ call: CAPPluginCall) {
        let l = call.getString("lang") ?? "uk"
        let out: [[String: Any]] = Self.listed(l).map { v in
            var q = "default"
            if v.quality == .enhanced { q = "enhanced" }
            if #available(iOS 16.0, *) { if v.quality == .premium { q = "premium" } }
            return ["id": v.identifier, "name": v.name, "quality": q]
        }
        call.resolve(["voices": out])
    }
    @objc func sample(_ call: CAPPluginCall) {
        let l = call.getString("lang") ?? "uk", text = call.getString("text") ?? ""
        let id = call.getObject("voice")?["id"] as? String
        DispatchQueue.main.async {
            self.doPause()
            self.sampler.stopSpeaking(at: .immediate)
            let u = AVSpeechUtterance(string: text)
            u.voice = id.flatMap { AVSpeechSynthesisVoice(identifier: $0) } ?? AVSpeechSynthesisVoice(language: Self.bcp(l))
            self.sampler.speak(u)
            call.resolve()
        }
    }
    @objc func setVoice(_ call: CAPPluginCall) {
        let id = call.getObject("voice")?["id"] as? String
        DispatchQueue.main.async { self.chosen = id; if self.playing { self.say() }; call.resolve() }
    }
    @objc func pause(_ call: CAPPluginCall) { DispatchQueue.main.async { self.doPause(); call.resolve() } }
    @objc func resume(_ call: CAPPluginCall) { DispatchQueue.main.async { self.doResume(); call.resolve() } }
    @objc func stop(_ call: CAPPluginCall) { DispatchQueue.main.async { self.doStop(); call.resolve() } }
    @objc func seek(_ call: CAPPluginCall) { DispatchQueue.main.async { self.doSeek(call.getInt("index") ?? 0); call.resolve() } }
    @objc func setRate(_ call: CAPPluginCall) {
        DispatchQueue.main.async { self.rate = call.getFloat("rate") ?? 1; if self.playing { self.say() }; call.resolve() }
    }
    @objc func hasVoice(_ call: CAPPluginCall) { call.resolve(["ok": voice(call.getString("lang") ?? "uk") != nil]) }
    @objc func openSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let u = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(u) }
            call.resolve()
        }
    }

    /// T16 (A-231 (1)): TEST recordings for CD - the simulator tour calls it; the same buffer path as reading (write -> buffers), here into
    /// Library/Caches/tts_research/<name>.caf; nothing is published, no screen offers it. No voice of the tag = nothing recorded (never another voice).
    @objc func record(_ call: CAPPluginCall) {
        let text = call.getString("text") ?? ""
        let tag = call.getString("tag") ?? "ru-RU"
        let name = String((call.getString("name") ?? "rec").filter { $0.isLetter || $0.isNumber || $0 == "_" })
        let os = ProcessInfo.processInfo.operatingSystemVersionString
        DispatchQueue.main.async {
            guard let v = AVSpeechSynthesisVoice(language: tag) else {
                call.resolve(["path": "", "bytes": 0, "engine": "AVSpeechSynthesizer: no voice for \(tag) | \(os)"]); return
            }
            let dir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("tts_research")
            try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            let url = dir.appendingPathComponent(name + ".caf")
            try? FileManager.default.removeItem(at: url)
            let u = AVSpeechUtterance(string: text)
            u.voice = v
            let engine = "AVSpeechSynthesizer \(v.identifier) quality \(v.quality.rawValue) | \(os)"
            let rec = RecFile()
            self.recSynth.write(u) { buffer in
                guard !rec.done else { return }
                guard let pcm = buffer as? AVAudioPCMBuffer, pcm.frameLength > 0 else {
                    rec.done = true; rec.file = nil
                    let size = ((try? FileManager.default.attributesOfItem(atPath: url.path))?[.size] as? NSNumber)?.intValue ?? 0
                    call.resolve(["path": url.path, "bytes": size, "engine": engine]); return
                }
                do {
                    if rec.file == nil { rec.file = try AVAudioFile(forWriting: url, settings: pcm.format.settings, commonFormat: pcm.format.commonFormat, interleaved: pcm.format.isInterleaved) }
                    try rec.file?.write(from: pcm)
                } catch { rec.done = true; rec.file = nil; call.reject("write: \(error)") }
            }
        }
    }
}

/// T16: the file being written by one test recording (a box the synthesizer's callback writes into)
private final class RecFile { var file: AVAudioFile?; var done = false }

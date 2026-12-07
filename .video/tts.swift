import AVFoundation
import Foundation

let args = CommandLine.arguments
guard args.count >= 4 else {
    print("usage: tts <text-file> <voice-id|auto> <out.caf> [rate] [pitch]")
    exit(2)
}
let text = try String(contentsOfFile: args[1], encoding: .utf8)
let voiceId = args[2]
let outURL = URL(fileURLWithPath: args[3])
let rate = args.count > 4 ? (Float(args[4]) ?? 0.47) : 0.47
let pitch = args.count > 5 ? (Float(args[5]) ?? 1.0) : 1.0

var chosen = voiceId == "auto" ? AVSpeechSynthesisVoice(language: "en-US") : AVSpeechSynthesisVoice(identifier: voiceId)
if chosen == nil { chosen = AVSpeechSynthesisVoice(language: "en-US") }
let voice = chosen!
FileHandle.standardError.write("voice: \(voice.name) [\(voice.identifier)] quality=\(voice.quality.rawValue) rate=\(rate)\n".data(using: .utf8)!)

let synth = AVSpeechSynthesizer()
let utterance = AVSpeechUtterance(string: text)
utterance.voice = voice
utterance.rate = rate
utterance.pitchMultiplier = pitch
utterance.postUtteranceDelay = 0.15

var file: AVAudioFile?
let done = DispatchSemaphore(value: 0)

final class Delegate: NSObject, AVSpeechSynthesizerDelegate {
    let signal: () -> Void
    init(_ signal: @escaping () -> Void) { self.signal = signal }
    func speechSynthesizer(_ s: AVSpeechSynthesizer, didFinish u: AVSpeechUtterance) { signal() }
    func speechSynthesizer(_ s: AVSpeechSynthesizer, didCancel u: AVSpeechUtterance) { signal() }
}
let delegate = Delegate { done.signal() }
synth.delegate = delegate

synth.write(utterance) { buffer in
    guard let pcm = buffer as? AVAudioPCMBuffer, pcm.frameLength > 0 else { return }
    if file == nil {
        file = try? AVAudioFile(
            forWriting: outURL,
            settings: pcm.format.settings,
            commonFormat: pcm.format.commonFormat,
            interleaved: pcm.format.isInterleaved
        )
    }
    try? file?.write(from: pcm)
}

while done.wait(timeout: .now()) == .timedOut {
    RunLoop.current.run(mode: .default, before: Date(timeIntervalSinceNow: 0.05))
}
file = nil
print("written \(outURL.path)")

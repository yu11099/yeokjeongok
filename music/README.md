# 음악

반주는 [ACE-Step 1.5](https://github.com/ace-step/ACE-Step-1.5) turbo 모델(MIT)로 만든 노래에서 목소리를 뺀 것이다. 사람이 연주하거나 녹음한 소리가 아니다.
멜로디는 그 노래의 가락을 받아 적어 피아노로 친다.

`piano/`는 [Salamander Grand Piano V3](https://archive.org/details/SalamanderGrandPianoV3)(Alexander Holm, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/))에서 열두 음을 골라 길이와 크기를 다듬은 것이다. 파일 이름은 MIDI 음 번호다.

| 곡 | seed | 요청한 빠르기 | 지시문 |
|---|---|---|---|
| walk | 941 | 116 | bright upbeat funk pop, bouncy bass, crisp claps, electric piano chords, cheerful and playful, strong catchy sing-along vocal melody with long sustained notes and short bouncy phrases, clear solo female vocal, full backing band with drums, bass and warm chords, tight steady beat, clean modern mix, no lead instrument solo, no backing vocals |
| ridge | 941 | 104 | uplifting epic folk pop anthem, big drums, strummed acoustic guitar chords, strings, wide open and hopeful, strong catchy sing-along vocal melody with long sustained notes and short bouncy phrases, clear solo female vocal, full backing band with drums, bass and warm chords, tight steady beat, clean modern mix, no lead instrument solo, no backing vocals |
| city | 941 | 110 | romantic night city pop, disco drums, slap bass, lush electric piano and synth chords, stylish, strong catchy sing-along vocal melody with long sustained notes and short bouncy phrases, clear solo female vocal, full backing band with drums, bass and warm chords, tight steady beat, clean modern mix, no lead instrument solo, no backing vocals |
| gadget | 941 | 124 | quirky cute electro swing pop, bouncy drums, finger snaps, staccato chords, mischievous and funny, strong catchy sing-along vocal melody with long sustained notes and short bouncy phrases, clear solo female vocal, full backing band with drums, bass and warm chords, tight steady beat, clean modern mix, no lead instrument solo, no backing vocals |
| night | 941 | 130 | dark emotional synthwave, pounding kick, big clap, pulsing bass, wide synth chords, dramatic minor melody, strong catchy sing-along vocal melody with long sustained notes and short bouncy phrases, clear solo female vocal, full backing band with drums, bass and warm chords, tight steady beat, clean modern mix, no lead instrument solo, no backing vocals |
| lamp | 982 | 92 | cozy warm ballad pop, soft punchy drums, round bass, gentle piano chords and pads, tender lullaby feeling, strong catchy sing-along vocal melody with long sustained notes and short bouncy phrases, clear solo female vocal, full backing band with drums, bass and warm chords, tight steady beat, clean modern mix, no lead instrument solo, no backing vocals |

원본에서 24마디를 잘라 중고음을 올린 뒤 mp3 128kbps로 저장했다(`scripts/beats.py`).

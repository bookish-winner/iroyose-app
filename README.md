# いろよせ

パネルを横になぞって色をそろえる、スマホ向けのパズルゲームです。絵・音楽・キャラクターはすべてこのゲームのために作ったものです。

## 遊び方
公開ページをスマホで開きます。ホーム画面に追加すると、全画面で、電波がなくても遊べます。

- iPhone: Safariの共有ボタン →「ホーム画面に追加」
- Android: Chromeのメニュー →「ホーム画面に追加」または「アプリをインストール」

記録は、それぞれの端末の中だけに保存されます。

## 中身
- `src/` ゲーム本体
- `docs/` 公開される一式（`tools/build.py` が `src/` から作る。直接は直さない）
- `tools/` 組み立て・テスト・自動プレイヤー

## 使わせてもらったもの
- 状態遷移と時間の数値の参考: [Panel Attack](https://github.com/panel-attack/panel-game)（zlib License）。プログラムは新しく書いたもので、Panel Attack そのものではありません。
- 書体: DotGothic16、M PLUS 1p、Press Start 2P（SIL Open Font License 1.1、`docs/fonts/` にライセンス文）

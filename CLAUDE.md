# 直すときの手順
1. `src/` を直す（`docs/` は自動で作られるので触らない）
2. `node tools/engine.test.js` が全部通ること。曲を変えたら `node tools/lint_songs.js` で不備が 0 であること
3. `pip install fonttools brotli` のあと `python3 tools/build.py` で `docs/` を作り直す（`sw.js` の版も自動で変わる）
4. `src/` と `docs/` を一緒にコミットして push すると、GitHub Pages に反映される

# 守ること
- 他社のゲームの名前・用語・絵・音楽を入れない
- localStorage の `iroyose`（記録と設定）と `iroyose-game`（遊びかけ）の形を変えるときは、古い保存データも読めるようにする
- 新しい文字を画面に出したら、必ず `tools/build.py` を通す（書体は使う文字だけを入れている）
- 公開リポジトリなので、個人情報を書かない

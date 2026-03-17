# Ninja Français: 詞彙斬擊者

一個用 HTML5 Canvas + Vanilla JavaScript 做的《水果忍者》式法語詞彙反射訓練小遊戲。

## 玩法
- 上方會顯示任務：要切 `F`（陰性）或 `M`（陽性）。
- 用滑鼠拖曳或手指滑動斬擊空中的單字方塊。
- 切錯或漏掉該切的目標會扣 1 命；共 4 命。
- 每 20 秒任務會在 F/M 間切換。
- 分數愈高，系統會愈常出「例外多／字尾唔明顯」嘅刁鑽名詞。
- 開局頭 20 秒有 🛡️ 新手保護：斬錯／漏咗唔扣命，先熟習節奏。

## 執行
在專案根目錄（有 index.html 的資料夾）開一個伺服器：

```bash
python3 -m http.server 5173 --directory .
```

然後打開：
- http://localhost:5173

## 檔案
- index.html / style.css / main.js：遊戲本體
- DESIGN.md：詳細設計＋Prompt Engineering 4 階段拆解（可放進報告）

## 使用圖片素材（可選）
把你有使用權的圖片放到 img/，重新整理頁面就會自動套用：
- img/bg.svg / img/bg.png / img/bg.jpg / img/background.svg / img/background.png / img/background.jpg：背景圖（會自動 cover 滿版並加暗色遮罩）
- img/tile.png 或 img/tile.jpg 或 img/board.png 或 img/board.jpg：木牌/方塊底圖（會自動裁切 cover 到方塊大小）
- img/mascot.svg（或 mascot.png / character.*）：背景右下角嘅卡通角色裝飾（可選）

（專案已內建一張原創背景：img/bg.svg，直接開就會看到）

也可以不放檔案：
- 直接把圖片檔拖曳丟到遊戲畫面，會立刻套用為背景（而且會記住你揀嘅圖，重新整理都仲喺度）
- 拖曳時按住 Shift（或檔名含 tile/board），會套用為木牌/方塊底圖
- 右上角「背景 🖼️」可以直接揀相做背景；「重設 ♻️」一鍵返預設

註：請只用你有權使用／可自由使用嘅圖片。

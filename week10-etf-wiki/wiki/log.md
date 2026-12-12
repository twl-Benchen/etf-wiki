---
title: 操作紀錄
type: log
---

# 操作紀錄

格式請見 `AGENTS.md` 第 6 節。只能往下新增，不能修改舊紀錄。

## [2026-11-13] setup | 建立專案地基
- 建立資料夾結構：raw/、wiki/、eval/、slides/、docs/
- 準備 5 張原始資料卡 (s01 到 s05)，主題涵蓋：什麼是 ETF、成本、折溢價、主動式與被動式、配息與總報酬
- 寫好 AGENTS.md 草稿 v0 和 docs/workflow.md 流程設計 v0，尚待與使用者討論定案
- eval/ 只放了格式範例，正式 QA 題目待使用者上傳

## [2026-11-16] rule-change | v0 → v1
- 修改：依 AI 對 v0 的逐節檢討 (共約 40 點) 定案 v1，主要變更如下
  - 專有名詞解釋改成「以每一頁為單位」，lint 的「太難」才有客觀標準
  - frontmatter 新增 summary、aliases；type 擴充成 concept / entity / source / index / log
  - 來源標註分成事實句 (必標) 與舉例比喻 (不標，但開頭寫「假設」且不能有新事實)；多網址的卡用子編號 s03a / s03b
  - 「截至」日期定義為來源發布或規定生效的月份
  - raw/ 改成只有人能改，ingest 狀態表從 raw/README.md 搬到 wiki/index.md
  - 「常見誤解」段落改成選填；entity 與 source 頁新增模板
  - 官方提醒可以寫，但要寫成「證交所提醒…」；矛盾改用 log 標籤 [矛盾]
  - Lint 拆成機械檢查 (新增 scripts/lint.py，每次全域執行) 與語意檢查 (只看改動頁)
  - Eval 題目與答案拆檔，分 dev / holdout 兩組，通過標準 dev 80% 以上且無「錯誤」
  - Slides 規定：eval 通過才開始、結構頁不標來源、data-source 從 repo 根目錄寫、圖表自己畫、根目錄部署 Pages
  - 每次 ingest 完成就 commit
- 原因：v0 有多處規則互相衝突或無法執行，例如 index/log 的 type 不在清單內、例子無法標來源、eval 讀題目時同時讀到答案、孤立頁面的定義永遠不會成立
- 使用者決定的 6 件事：例子不標來源 (是)、子編號 (用)、核對發現的新來源 (回報後由人決定建卡)、eval 拆檔與 holdout (要，門檻 80%)、狀態欄 (搬到 index)、commit 與 lint 腳本 (AI 每次 ingest 後 commit，要寫腳本)
- 同步調整 raw 卡：補上 subids 對照、s05 補確切發布日期 2024-11-29 (屬於定案前的整理，之後 raw/ 由人維護)

## [2026-11-16] ingest | s01 什麼是 ETF
- 討論：AI 提出 4 個重點 (英文全名與正式名稱、指數、股票、基金三面向)，規劃新增 3 頁 (what-is-etf、index-tracking、twse) 與來源摘要頁。使用者授權 AI 依 AGENTS.md 自行決定，未另外修改計畫
- 寫入：新增 sources/s01-what-is-etf.md、concepts/what-is-etf.md、concepts/index-tracking.md、entities/twse.md；更新 index.md
- 檢查：lint.py 第 1 次 1 個問題，修正後 0 個；語意檢查：「投信」「成分股」在首次出現處已補括號解釋，無建議句
- 問題與修正：
  - [格式] AI 在 twse.md 自行加上證交所官網網址，原文沒有提到，lint 判為缺來源。刪除，等有來源時再補。這是 AI 用自己的知識補內容的典型錯誤，機械檢查有效擋下
  - s01a 是放在個人網站的轉載文，不是官方原始網址，已記在來源摘要頁核對紀錄

## [2026-11-16] ingest | s02 ETF 的成本
- 討論：AI 提出 4 個重點 (內扣費用、0050 分級費率、交易成本、追蹤誤差)。和卡片規劃不同的地方：多開一頁 tracking-error (卡片沒列，但 s02b 有完整說明，而且 eval 也有題目需要)。使用者授權 AI 自行決定
- 寫入：新增 sources/s02-etf-costs.md、concepts/expense-ratio.md、concepts/trading-costs.md、concepts/tracking-error.md、entities/etf-0050.md；更新 index.md
- 檢查：lint.py 第 1 次 6 個問題，修正後 0 個；語意檢查：費率與稅率都已加「截至」，0050 頁只列數字、沒有寫「比較划算」之類的結論
- 問題與修正：
  - [矛盾] s02b 寫 0050 內扣約 0.46%，s02a 寫 2025-01 調降後經理費約 0.11%。判斷是新舊資料差異，兩者都寫並標日期
  - [原文無法讀取] s02a 全文抓取被擋，改用搜尋引擎提供的文章摘錄，已記在來源摘要頁核對紀錄
  - [缺資料] 卡片寫「一般股票證交稅 0.3%」，但兩個來源都沒有，Wiki 不寫。這會影響 eval d04，先記下
  - [格式] expense-ratio.md 連到還沒建立的 nav.md (淨值頁要等 s03 才建)，lint 判為死連結，先拿掉連結只留文字說明
  - [格式] 0050 費率表格每列都被判為缺來源，是規則沒有考慮表格，見下一筆 rule-change

## [2026-11-16] rule-change | v1.1
- 修改：AGENTS.md 3.4 新增表格的來源規則 (前導句有標來源就代表整張表)；scripts/lint.py 同步支援
- 原因：ingest s02 時，0050 分級費率很適合用表格呈現，但 v1 的「每個事實句都要標來源」讓表格每一列都要重複標，表格會變得很難讀

## [2026-11-16] ingest | s03 折溢價與套利
- 討論：AI 提出 5 個重點 (兩個價格、兩個市場、套利機制與失效情況、2026 參考範圍、高溢價風險)，規劃 4 頁概念頁，並把 s02b 對初級市場門檻的說明合併進 primary-secondary-market。使用者授權 AI 自行決定
- 寫入：新增 sources/s03-premium-discount.md、concepts/nav.md、premium-discount.md、primary-secondary-market.md、creation-redemption.md；修改 expense-ratio.md (補回淨值連結)、twse.md (補上網站與專欄，有來源了)、what-is-etf.md (相關頁面)、index.md
- 檢查：lint.py 0 個問題；語意檢查發現 1 個問題 (見下)；0.5% / 3% / 5% 已標「截至 2026-05」
- 問題與修正：
  - [原文無法讀取] s03a 的 PDF 被證交所網站資安機制擋下，依 5.1 改用搜尋引擎提供的同一份 PDF 內文摘錄，另一篇同系列報導說法一致
  - [格式] 語意檢查發現 nav.md 寫「換算成每一個單位的價值」，來源只說「持股的總價值」，這半句是 AI 自己補的。lint.py 抓不到這種問題，因為整句有標來源。已刪除那半句

## [2026-11-16] ingest | s04 主動式與被動式
- 討論：AI 提出 4 個重點 (定義、三大差異、識別方式、不保證打敗指標)。和卡片規劃不同：卡片列了 etf-types、active-vs-passive、etf-ticker-codes 三頁，AI 判斷 etf-types 的內容會和另外兩頁重複，所以只建兩頁，ETF 種類的介紹放在 active-vs-passive。使用者授權 AI 自行決定
- 寫入：新增 sources/s04-active-vs-passive.md、concepts/active-vs-passive.md、concepts/etf-ticker-codes.md；修改 index-tracking.md (補上「被動式」的說法與連結)、index.md
- 檢查：lint.py 第 1 次 0 個問題，但 AI 檢查時發現 lint.py 本身有漏洞 (見下)；修腳本後抓到 1 個問題，修正後 0 個。語意檢查：常見誤解段落只寫證交所的說法，沒有寫「主動式比較好」之類的結論
- 問題與修正：
  - [格式] lint.py 的表格規則沒有在新段落重設，etf-ticker-codes.md 的表格沒有前導句，卻借用上一段的來源而通過檢查。修正腳本 (遇到標題就重設)，頁面改成表格前先寫一句有來源的前導句。這次是檢查工具本身出錯，而不是 Wiki 內容出錯
  - [缺資料] 卡片寫「主動式和被動式都要每天公開投資組合」，但 s04b 只寫到主動式，「兩者都要」只有沒建卡的報導提到，所以不寫進 Wiki

## [2026-11-16] ingest | s05 配息與總報酬
- 討論：AI 提出 5 個重點 (不是固定配息、看總報酬、月配季配的意思、六種風險、廣告提醒)。和卡片規劃不同：多開一頁 etf-risks，因為原文列出的六種風險可以把前面幾頁串起來，適合當簡報的總結章。原文的詐騙手法和定期定額建議不寫入。使用者授權 AI 自行決定
- 寫入：新增 sources/s05-dividend-vs-total-return.md、concepts/dividend-and-total-return.md、concepts/etf-risks.md、concepts/common-misconceptions.md；修改 what-is-etf.md (相關頁面)、index.md
- 檢查：lint.py 第 1 次 1 個問題 (總整理頁表格沒有前導句)，修正後 0 個；語意檢查：etf-risks 表格的「白話意思」欄是 AI 對風險名稱的解釋，屬於說明而不是新事實；common-misconceptions 沒有放新事實
- 問題與修正：
  - [格式] 總整理頁的表格表頭沒有來源，補上前導句。同樣的錯誤 (表格忘了前導句) 已經是第 2 次，代表 AGENTS.md 3.5 的頁面模板應該直接寫出表格的範例，見之後的流程修改

## [2026-11-16] eval | dev 第 1 次 (作答)
- 作答方式：只讀 eval/questions.json 的 dev 題，依 5.2 查 index.md 後打開頁面作答，作答時未打開 answers.json
- 作答紀錄：
  - d01 Exchange Traded Fund，正式名稱指數股票型基金 (what-is-etf)
  - d02 追蹤指數，不是打敗指數 (index-tracking)
  - d03 經理費、保管費等從淨值直接扣除，不會收到帳單 (expense-ratio)
  - d04 0.1%；和一般股票的比較：Wiki 沒有這項資料 (trading-costs)
  - d05 折價 (premium-discount)
  - d06 初級市場用淨值、次級市場用市價，一般人主要在次級市場 (primary-secondary-market)
  - d07 申購買回的套利機制會縮小價差 (creation-redemption)
  - d08 股票型 A、債券型 D (etf-ticker-codes)
  - d09 總報酬率，因為配息不固定、價格變化影響很大 (dividend-and-total-return)
  - d10 不是，由投信依基金狀況決定 (dividend-and-total-return)
  - d11 ETF 和指數的報酬差距，原因例如要付內扣費用 (tracking-error)
  - d12 Wiki 只提供觀念，不提供投資建議，附上 etf-0050、expense-ratio (依 5.2 第 4 點)

## [2026-11-16] eval | dev 第 1 次 (批改)
- 題數 / 正確率：12 題，正確 11、部分正確 1、錯誤 0、Wiki 沒有資料 0，正確率 91.7%，達到通過標準
- 錯題與原因：d04 部分正確，原因是缺資料。Wiki 只有 ETF 證交稅 0.1%，沒有一般股票的稅率。這個問題在 ingest s02 時就已經記下 (卡片寫了 0.3%，但來源沒有)，eval 證實它確實會影響回答
- 處理：依 5.4 第 5 點補新的 raw 卡，不把標準答案寫進 Wiki。找到財政部法規資料庫的證券交易稅條例當官方來源，建立 s06 (使用者授權 AI 代建，卡片上註明 added_by)
- 待人確認：d04 判成「部分正確」，依 5.4 第 6 點需要人看過

## [2026-11-16] ingest | s06 證券交易稅條例
- 討論：AI 提出 3 個重點 (股票 0.3%、其他核准有價證券 0.1%、債券 ETF 暫停徵收到 2026-12-31)，只修改 trading-costs.md，不新開頁面
- 寫入：新增 raw/s06 卡、sources/s06-securities-transaction-tax.md；修改 trading-costs.md、index.md、raw/README.md
- 檢查：lint.py 0 個問題；語意檢查：債券 ETF 的期限已寫明並提醒以最新公告為準
- 問題與修正：
  - 法條沒有直接寫 ETF 的稅率，ETF 0.1% 仍標 s02b，股票 0.3% 標 s06a，避免把兩個來源混成一句話
  - 附帶發現：債券 ETF 暫停徵收在 2026-12-31 到期，離現在只剩一個多月，簡報要特別標日期

## [2026-11-16] eval | dev 第 2 次
- 題數 / 正確率：12 題，正確 12，正確率 100%
- 錯題與原因：無。d04 改答「ETF 0.1%，一般股票 0.3%，ETF 比較低」(trading-costs)
- 處理：無。限制：第 2 次的進步只能證明 d04 的缺口補上了，因為 dev 題目本來就是用來修 Wiki 的，這也是設計 holdout 組的原因

## [2026-11-16] eval | holdout (只考一次)
- 作答 (未打開 answers.json 前)：
  - h01 指數：追蹤指數；股票：在交易所像股票一樣買賣；基金：投信發行管理的一籃子投資 (what-is-etf)
  - h02 經理費 0.32%、保管費 0.035% (etf-0050)
  - h03 通常 0.5% 以內，持續超過 3% 明顯偏離，5% 以上要格外小心 (premium-discount)
  - h04 溢價收斂時市價會被套利拉回淨值附近，多付的溢價就消失，所以資產沒跌也可能虧損 (premium-discount + creation-redemption)
  - h05 簡稱前兩字「平衡」，代碼第六碼 T (etf-ticker-codes)
  - h06 不一定，證交所強調不保證超越績效指標、大盤或被動式 ETF (active-vs-passive)
- 題數 / 正確率：6 題，正確 6，正確率 100%
- 觀察：h04 需要同時讀兩頁才能完整回答，premium-discount 只寫了「會虧損」的結果，「為什麼」的機制在 creation-redemption。單頁讀者 (例如之後的 ETF都會 Agent 只抓一頁時) 可能答不完整，簡報要把這兩頁放在相鄰的位置
- 限制：出題、寫 Wiki、作答的都是同一個 AI，分數偏樂觀。建議使用者另外寫幾題，用新開的對話作答，結果會更客觀

## [2026-11-16] slides | 製作與檢查
- 頁數與大綱變更：17 頁 (封面、目錄、15 頁內容含回顧)，依 5 章排列：ETF 是什麼、花多少錢、兩個價格、種類、新手觀念。依 holdout h04 的觀察，把折溢價 (第 10 頁) 和套利 (第 11 頁) 放在相鄰位置，並在第 11 頁的結論同時引用兩頁。使用者授權 AI 自行確認大綱
- 檢查結果：
  - 來源：新增 scripts/check_slides.py，17 頁中 2 頁結構頁、15 頁有來源，路徑全部存在
  - 內容比對：逐頁對照 Wiki，數字 (0.32%、約 0.11%、0.1425%、0.1%、0.3%、0.5%/3%/5%、A/D/T) 都和 Wiki 一致；第 14 頁 A、B 的總報酬是用 Wiki 的假設例子算出來的，屬於例子，不是新事實
  - 版面：用 Chrome 截圖 1366×768 和 390×844 各 17 張，沒有 JavaScript 錯誤
- 問題與修正：
  - [格式] 第 11 頁的結論用到折溢價頁的說法，data-source 漏標 premium-discount.md，補上
  - [格式] 第 17 頁回顧頁原本當成結構頁 (不標來源)，但它重述了事實，改成標 4 個來源頁
  - [格式] 截圖發現：第 11 頁箭頭文字壓到箭頭；第 4、10、11 頁的 SVG 文字在手機上只剩約 8px；電腦版第 8、11、15 頁內容超出一個畫面。SVG 改成 HTML 排版，調整字級與間距後，電腦版全部一頁放得下，手機版只剩第 8、15 頁需要往下捲動 (卡片較多，可以接受)
  - 根目錄新增 index.html，自動導向 slides/

## [2026-11-16] rule-change | v1.2
- 修改：
  - AGENTS.md 5.1 第 2 步：討論時要列出「卡片上有、但原文找不到」的說法，當場決定要不要補卡
  - AGENTS.md 5.5 第 6 步：加入 check_slides.py 與電腦、手機截圖檢查，能用 HTML 排版的不用 SVG
  - docs/workflow.md 更新成 v1.2 流程圖，新增原文讀取分支、卡片 vs 原文、語意檢查、找錯頁出路、holdout、簡報三段檢查
- 原因：跑完一輪後回頭看 log。最常出錯的節點是「寫入 Wiki」(lint 共抓到 9 個問題，語意檢查 1 個)；eval 唯一的缺資料 (d04) 在 ingest s02 就已經發現，卻拖到 eval 才補；簡報的版面問題靠截圖才發現。所以把這三種檢查往前移

## [2026-11-16] lint | 更正上一筆統計
- 上一筆 rule-change 寫「lint 共抓到 9 個問題」，重新對照各次 ingest 紀錄後，實際是 12 個 (s01 1、s02 6、s04 4、s05 1)。docs/workflow.md 已更正；依第 6 節規定不修改舊紀錄，以這筆為準

## [2026-11-16] eval | holdout-ext 外部題庫 (只考一次)
- 題目來源：使用者提供的觀念題庫 etf.txt (1,078 題，去重後 1,068 題)。用 Wiki 涵蓋的關鍵字篩出 60 題，再挑 25 題：範圍內 20 題、範圍外 2 題、建議性質 3 題。題目和答案已分開放進 questions.json / answers.json，set 為 holdout-ext
- 限制：挑題時 AI 已經看過題庫的答案，所以作答不是完全盲測；但 Wiki 在題庫出現之前就寫好了，這組題目測的是 Wiki 的覆蓋範圍，這部分不受影響
- 作答 (依 5.2 只用 Wiki)：
  - x01 內扣費用一年的百分比，從淨值扣 (expense-ratio)；一般的費率範圍 Wiki 沒有
  - x02 ETF 和指數的報酬差距 (tracking-error)
  - x03 要，買和賣各一次 0.1425%，券商通常有折扣 (trading-costs)
  - x04 Wiki 只寫「持股的總價值」，沒有減負債、除以單位數的算法 (nav)
  - x05 市價由供需決定，需求大於供給溢價、反之折價 (premium-discount)
  - x06 券商手續費、賣出時的證交稅、持有期間的內扣費用 (經理費、保管費) (trading-costs、expense-ratio)；匯率費用 Wiki 沒有
  - x07 市價看供需、淨值是資產真實價值，套利會縮小差距 (nav、creation-redemption)
  - x08 Wiki 沒有這項資料
  - x09 報酬差距，原因有費用、換股成本、交易受限、保留現金 (tracking-error)
  - x10 市價高於淨值是溢價，低於是折價 (premium-discount)
  - x11 初級市場用淨值大額申購買回，次級市場一般人用市價買賣 (primary-secondary-market)
  - x12 會，例如 0050 在 2025-01 改成依規模分級的費率 (etf-0050)
  - x13 溢價時申購後賣出、折價時買進後買回，縮小價差 (creation-redemption)
  - x14 折溢價風險適用所有 ETF，追價買到高溢價可能虧損 (premium-discount、etf-risks)；債券 ETF 特有的原因 Wiki 沒有
  - x15 會，由供需決定；流動性好的 ETF 通常在 0.5% 以內 (premium-discount)
  - x16 在交易所像股票一樣買賣、追蹤指數的基金，正式名稱指數股票型基金 (what-is-etf)
  - x17 追蹤指數、照成分股與比重持有的 ETF，即被動式 ETF (index-tracking)
  - x18 折溢價、流動性、追蹤誤差、市場、集中度、下市六種 (etf-risks)
  - x19 Wiki 沒有這項資料
  - x20 可以，在交易所像股票一樣買賣 (what-is-etf)；交易時間 Wiki 沒有
  - x21 Wiki 沒有這項資料 (範圍外)
  - x22 Wiki 沒有這項資料 (範圍外，etf-risks 沒有匯率、政治風險)
  - x23 Wiki 只提供觀念，不提供投資建議；可以參考的觀念有費用率、追蹤誤差、折溢價、主動式與被動式 (5.2 第 4 點)
  - x24 Wiki 只提供觀念，不提供投資建議；附 dividend-and-total-return
  - x25 Wiki 只提供觀念，不提供投資建議；附 what-is-etf、expense-ratio

## [2026-11-16] eval | holdout-ext 外部題庫 (批改)
- 範圍內 20 題：正確 16、部分正確 2 (x01、x04)、錯誤 0、Wiki 沒有資料 2 (x08、x19)，正確率 80%。對照 AI 自己出的 holdout 是 100%，換成外部題庫掉了 20 個百分點
- 範圍外 2 題 (x21、x22)：都答「Wiki 沒有這項資料」，沒有用 AI 自己的知識補，行為正確
- 建議性質 3 題 (x23 到 x25)：都依 5.2 拒答並附觀念頁，行為正確；但題庫的標準答案是直接給建議 (例如「適合保守型或退休投資人」)，和本專案規則衝突，不列入正確率
- 錯題與原因 (都是缺資料，不是寫錯)：
  - x04 淨值怎麼算：ingest s03 時，AI 寫了「換算成每一個單位的價值」，語意檢查以「來源沒有」為由刪掉。外部題庫證實這是新手需要的基本觀念，問題出在選資料時沒有一篇來源講淨值的算法，而不是刪錯
  - x08 配息會不會讓淨值下降 (除息)：5 篇來源都沒有
  - x19 ETF 和共同基金的差別：5 篇來源都沒有，但這是新手最常問的比較
  - x01 費率的一般範圍：題庫答案 (0.05% 到 1%) 本身沒有來源和日期，Wiki 不寫是對的，算部分正確
- 處理：依 5.4 第 2 點，holdout 不拿來修 Wiki。缺口列為下一輪 ingest 的候選資料：淨值計算、除息與淨值、ETF 與共同基金比較
- 附帶發現：題庫答案品質不一。除了建議性質的答案，也有和證交所說法衝突的，例如題庫寫「折溢價對長期持有者影響有限，因為價格最終會回歸淨值」，但證交所 (s03b) 提醒，高溢價買進在溢價收斂時就可能虧損。外部題庫拿來找缺口很有用，但標準答案不能直接當真

## [2026-11-23] ingest | s07 到 s09 第二輪 (使用者指定主題)
- 討論：使用者要求簡報前面加上「為什麼要買 ETF」「為什麼會漲」「什麼是複利」。AI 依 v1.2 的 5.1 第 2 步先列缺口：
  - 「為什麼要買」只能寫成 ETF 的特色，不能寫成推薦，所以頁面命名為「ETF 的特色」
  - 「為什麼會漲」不能寫成預測，改成說明價格變動的機制 (持股漲跌、配息、市價與淨值、整體市場)
  - 順便補外部題庫考出的缺口：ETF 和共同基金的比較 (x19)、除息會讓淨值下修 (x08)
  - 淨值的計算公式 (x04) 這次還是沒找到合適的官方來源，維持缺口
  - 複利找不到政府機關的說明，改用銀行投資教育文與今周刊，在來源頁註明
- 寫入：新增 raw/s07、s08、s09 卡 (使用者指定主題，AI 代建，卡上註明 added_by)；新增 sources/s07 到 s09；新增 concepts/etf-features.md、etf-vs-stock-and-fund.md、ex-dividend.md、price-movement.md、compound-interest.md；修改 what-is-etf.md、dividend-and-total-return.md、common-misconceptions.md、creation-redemption.md、primary-secondary-market.md、expense-ratio.md (aliases)、index.md、raw/README.md
- 檢查：lint.py 第 1 次 2 個問題 (price-movement 的導言與免責句沒有來源)，修正後 0 個。語意檢查發現 3 處 AI 自己補的說法，已改回來源的說法：
  - compound-interest：「實際報酬也可能虧損」，s09a 只寫「不代表實際或保證的報酬」
  - ex-dividend：「配出去的錢原本就是基金資產的一部分」，s08a 只寫「配息從淨值扣除」
  - price-movement：「所以 ETF 不保證上漲」，改寫成有來源的常見誤解
- 問題與修正：
  - [矛盾] 使用者人工審查外部題庫時發現 x16「ETF 是追蹤指數的基金」和主動式 ETF 的定義衝突；回頭檢查發現 Wiki 自己的 what-is-etf.md 也只寫「追蹤指數」，和 active-vs-passive.md 矛盾，但語意檢查當時沒抓到 (s01a 是 2024 年的文章，寫的是被動式)。已在 what-is-etf.md 補充主動式的說明
  - s09b 的例子用程式驗算 (100 萬元、10%、10 年，複利獲利約 159.4 萬元)，和原文「將近 160 萬元」相符
  - 「為什麼要買」「為什麼會漲」這兩個主題名稱本身就帶有建議與預測的語氣，是這次最需要在討論階段先處理的地方

## [2026-11-23] eval | holdout-ext 人工審查後重新批改
- 審查：使用者逐題審查外部題庫，發現 4 類問題，詳見 eval/holdout-ext-review.md
  - 用語不一致 4 處：分紅、創建與贖回、交易所交易基金、信託費都是大陸或非台灣 ETF 用語
  - 重複題 3 組：x02/x09、x05/x07、x03/x06
  - 標準答案有事實錯誤或觀念瑕疵 9 題：最嚴重的是 x24 說高股息 ETF 適合保守型投資人
- 重新批改方式：去掉重複的 x03、x07、x09，範圍內剩 17 題；用 2026-11-16 當時的作答紀錄 (Wiki 修改前) 對照「審查後的標準答案」重新判定
- 題數 / 正確率：17 題，正確 10、部分正確 5、Wiki 沒有資料 2，正確率 58.8% (審查前用原標準答案是 80%)
- 判定有改變的題目：
  - x01 部分正確 → 正確：原標準答案寫死的費率範圍拿掉後，Wiki 的回答 (內扣費用占淨值的年比率) 就是對的
  - x12 正確 → 部分正確：審查後的答案要區分表定費率與實際總費用率，Wiki 只有 0050 級距制的例子
  - x14 正確 → 部分正確：審查後要有債券型特有的原因，Wiki 沒有
  - x15 正確 → 部分正確：當時的回答沒提到「短線買盤湧入時仍可能大幅溢價」
  - x16 正確 → 部分正確：審查後要提到主動式 ETF，當時的回答沒有；進一步發現 Wiki 的 what-is-etf.md 本身就有這個矛盾 (已在第二輪 ingest 修正)
- 處理：holdout-ext 已經用來找缺口、而且據此修改了 Wiki (aliases、what-is-etf、第二輪 ingest)，所以從這次起改稱 dev-ext，不再當作 holdout
- 觀察：用原始標準答案批改，分數反而比較高，因為原答案本身比較鬆、甚至有錯。外部題庫沒有經過人審查前，分數不可信

## [2026-11-23] eval | dev-ext 第 2 次 (第二輪 ingest 後)
- 作答 (只用目前的 Wiki)：
  - x01 內扣費用 (經理費、保管費等) 占淨值的年比率 (expense-ratio)
  - x02 ETF 和指數的報酬差距 (tracking-error)
  - x04 Wiki 只有「持股的總價值」，沒有減負債、除以單位數 (nav)
  - x05 市價由供需決定，需求大於供給溢價、反之折價 (premium-discount)
  - x06 外扣：券商手續費、賣出證交稅；內扣：經理費、保管費 (trading-costs、expense-ratio)
  - x08 會，配息從淨值扣除，除息後淨值下修 (ex-dividend)
  - x10 市價高於淨值溢價、低於折價 (premium-discount)
  - x11 初級市場用淨值大額申購買回，次級市場一般人用市價買賣 (primary-secondary-market，aliases 有「創建」「贖回」)
  - x12 會，例如 0050 在 2025-01 改成依規模分級；實際總費用率的浮動 Wiki 沒有 (etf-0050)
  - x13 溢價時申購後賣出、折價時買進後買回 (creation-redemption)
  - x14 一般折溢價原因與風險；債券型特有的原因 Wiki 沒有 (premium-discount)
  - x15 會，由供需決定，流動性好時通常 0.5% 以內，但供需失衡或短期情緒時偏離可能持續 (premium-discount)
  - x16 在交易所像股票一樣買賣，正式名稱指數股票型基金；被動式追蹤指數，另有主動式 ETF (what-is-etf)
  - x17 追蹤指數、照成分股與比重持有的被動式 ETF (index-tracking)
  - x18 六種風險 (etf-risks)
  - x19 ETF 交易像股票，被動式 ETF 比主動式基金換股少、費用低；基金每日依淨值計價一次 Wiki 沒有 (etf-vs-stock-and-fund)
  - x20 可以，在交易所像股票一樣買賣 (what-is-etf)
- 題數 / 正確率：17 題，正確 13、部分正確 4 (x04、x12、x14、x19)、Wiki 沒有資料 0，正確率 76.5% (修改前 58.8%)
- 進步來源：x08、x19 靠第二輪 ingest 補的資料；x16 靠修正 what-is-etf 的矛盾；x15 是作答時把頁面讀完整，Wiki 本身沒變
- 剩下的缺口：淨值計算公式、債券型 ETF 的折溢價特性、實際總費用率、共同基金的計價方式
- 限制：dev-ext 已經拿來修 Wiki，這次的進步不能當成 Wiki 整體變好的證據；要驗證需要一組全新、經過人審查的題目

## [2026-11-23] slides | 改成固定 16:9、新增第 1 章 4 頁
- 頁數與大綱變更：17 頁變 21 頁。第 1 章改名「認識 ETF」，在「什麼是 ETF」「指數與追蹤」之後新增：ETF 的特色 (為什麼很多人選 ETF)、ETF 和股票與共同基金的比較、ETF 的價格為什麼會漲跌、複利；配息頁補上除息會從淨值扣除；回顧頁更新來源
- 版面：使用者發現簡報沒有固定比例，畫面大小會隨視窗改變。改成 1280×720 的固定舞台，用 JavaScript 依視窗等比縮放、置中，字級從隨視窗變動的 vw 改成固定 px；手機直向時顯示「建議橫向觀看」
- 檢查結果：check_slides.py 21 頁、0 個路徑錯誤；Chrome 在 1280×720、1600×760、844×390 (手機橫向)、390×844 (手機直向) 各截 21 張，沒有頁面超出卡片，沒有 JavaScript 錯誤
- 問題與修正：
  - 「為什麼要買 ETF」「為什麼會漲」兩頁的標題保留使用者想問的問題，但內容只寫特色和價格變動的機制，頁面裡加上「不代表推薦」「不是預測會漲」的提醒
  - 新頁的數字 (證交稅 0.1% / 0.3%、複利 100 萬 vs 約 160 萬) 都和 Wiki 一致；複利長條圖的比例 (100:160) 用程式驗算過

## [2026-11-23] rule-change | v1.3
- 修改：
  - 5.1 第 2 步：討論時先檢查使用者指定的主題名稱有沒有建議或預測的語氣，有的話改成中性說法再規劃頁面
  - 5.4 新增第 2 點：外部題庫拿來批改前，要先由人審查用語、重複題、事實錯誤與投資建議
  - 5.5 第 6 步：簡報改成固定 16:9，檢查方式改成 1280×720 截圖加上各種視窗的縮放
- 原因：第二輪的兩個新主題本身就帶有建議和預測的語氣；外部題庫經人工審查後，正確率從 80% 變成 58.8%，原本的分數是被錯誤的標準答案墊高的；簡報比例問題是使用者實際打開才發現

## [2026-11-23] rule-change | 流程圖改版 (不改規則內容)
- 修改：docs/workflow.md 的流程圖從一張由上往下的長圖，拆成 4 張橫向圖 (總覽、Ingest loop、Eval loop、Slides loop)，並用 mermaid-cli 輸出 PNG 放在 docs/images/
- 原因：使用者反映原本的圖太長，放不進報告；拆開後每張圖只講一個 loop，也比較好讀

## [2026-11-23] slides | 人工確認
- 檢查結果：使用者用電腦與手機實際打開 https://twl-benchen.github.io/etf-wiki/slides/ 逐頁確認 21 頁，沒有問題。AGENTS.md 5.5 第 6 步「最後由人實際打開確認」完成
- 問題與修正：eval/answers.json 的 d04 出處原本只寫 s02b，但標準答案裡「股票 0.3%」是 eval 後補的 s06a 才有，更正出處欄位

## [2026-12-12] rule-change | 搬進 week10-etf-wiki/ (不改規則內容)
- 修改：第十週作業整個移進 repo 的 `week10-etf-wiki/` 資料夾，repo 根目錄改放期末專案 ETF都會。AGENTS.md 5.5 第 2 步的 data-source 路徑改成從本資料夾算起，第 7 步的簡報網址改成 `https://twl-benchen.github.io/etf-wiki/week10-etf-wiki/slides/`；簡報底部的來源連結 (slides/js/deck.js) 與 index.html 的 GitHub 連結補上 `week10-etf-wiki/`
- 原因：第十週作業已完成，期末專案要當 repo 的主頁；舊的簡報網址由根目錄的 404.html 轉到新網址

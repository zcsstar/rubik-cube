# Store listing and search (ASO)

The App Store and Google Play text for Cubist, kept to the owner's store-search
standard (`store-search-standard` skill, owner 2026-12-17): every localization's
name, subtitle, keywords and Play texts with their lengths, why each word is
there, and the search ranks measured before and after each change.

- App Store: app ID `6770369409`. Name, subtitle and keywords change only with a
  new version, so review them before every submission.
- Google Play: `com.cheez.cubist`. Listing edits go live without a release.
- Any change in App Store Connect or Play Console needs the owner's approval.

## Decisions

**2026-12-17, owner: 1A 2A 3A 4A 5A 6A** (after the first review, prompted by
the MineAtlas session):

1. Add Chinese store pages: App Store zh-Hans and zh-Hant, Play zh-CN and
   zh-TW. zh-Hant uses Taiwan and Hong Kong words (魔術方塊, 扭計骰).
2. English App Store subtitle and keywords: read the current keywords in App
   Store Connect first, then propose. Direction: 3x3, 2x2 and tutorial in the
   subtitle; add en-GB and en-AU, each with its own keywords.
3. System rating prompt in the next build (done in code, see below).
4. Play en-US short description → the trademark-free line below.
5. This file, plus a line in CLAUDE.md's release steps.
6. **"Rubik's" is a registered trademark** (Rubik's Brand / Spin Master), and
   Apple 2.3.7 and its search guidance rule out trademarked terms in metadata.
   Keep the existing uses (App Store name, the first line of the Play full
   description) for now; add it nowhere new; if the App Store keywords hold
   "Rubik", drop it in the next version. On a complaint, rename the App Store
   app to `Cubist – 3x3 & 2x2 Cube Solver` (30). Generic words are safe: cube
   solver, 3x3, 2x2, magic cube, puzzle cube, 魔方, 魔術方塊, 扭計骰.

## Status

**2026-12-23, 1.0.14 sent to both stores** (owner's go-ahead the same day). Name,
subtitles, keywords, descriptions and screenshots are unchanged (rank check
below).

- **App Store Connect:** build 36, submitted 16:06, released by itself once
  approved. What's New in all five localizations. The App Review notes say where
  the camera is used and how to see a solution without a cube at hand. App
  Information and App Compliance: nothing left to answer.
- **Google Play:** Production release **11 (1.0.14)**, live ads, 100%, notes in
  en-US, zh-CN, zh-TW and zh-HK. The first Play version that can scan (it now
  has the camera permission); the number of supported devices is the same.

**2026-12-17, owner: 1A 2A 3A** (second round): apply the English proposal,
make Chinese screenshots, add a Play zh-HK listing.

- **App Store Connect:** version **1.0.13**, build 35, live since 2026-12-17
  (submitted and approved the same day). All below checked after a reload.
  - zh-Hans and zh-Hant: name, subtitle, keywords, description (below).
  - en-US subtitle and keywords → the English table below; en-GB and en-AU
    added with their own subtitle and keywords. Their description is the en-US
    one with color → colour; What's New is the en-US one.
  - Support URL `https://github.com/zcsstar/rubik-cube/issues` and Marketing
    URL `https://zcsstar.github.io/rubik-cube/` in all five localizations.
  - Screenshots: zh-Hans and zh-Hant each have 7 iPhone 6.9" (large display)
    and 7 iPad 13" shots from `store-assets/screenshots-zh/`. en-GB and en-AU
    show the en-US ones.
  - What's New in every language announces the rating prompt; the App Review
    notes explain it.
  - App Privacy: the privacy policy URL was missing in en-GB and en-AU; added
    (`https://zcsstar.github.io/rubik-cube/privacy`, as in the other three).
  - Build 35 (1.0.13, iOS Release run 49947915826 from tag `v1.0.13-ios`).
  - Rank check re-run before submission: same places as the baseline below.
- **Google Play:** live since 2026-12-17, together with Production release
  **10 (1.0.13)**, live ads, 100%:
  en-US short description (4A); zh-CN, zh-TW and
  zh-HK listings with their own title, short and full description, feature
  graphic and 7 phone screenshots. The zh tablet screenshots fall back to the
  English ones. AI asset declaration: "Don't label assets" (screenshots of the
  app itself; feature graphics are the English one with the line re-typeset).
- **AdMob:** Cubist Android shows Verified / Ready (checked 2026-12-17).
- **App Store ratings on 2026-12-23:** US 2.3 (3 ratings), India 3 (2), New
  Zealand 5 (1), China 5 (1). The only review (US, 1.0.12, two stars, "Corner
  twist") seems to be about cubes the app wouldn't take. Since the scan rework
  after 1.0.13 it says so when a corner is twisted, and how to put it right.

## Chinese screenshots (`store-assets/screenshots-zh/`)

Rendered from the production web build in Chinese at store size, with no
system bars (an Android capture with its status and navigation bars risks App
Store guideline 2.3.10). The camera shot uses the cube photo from the earlier
iPhone screenshot. Same seven screens as English: home, solve 3x3, camera,
paint, learn, practice, solve 2x2.

| Folder | Size | Used for |
|---|---|---|
| `iphone-6.9/` | 1320×2868, dark | App Store iPhone large display, zh-Hans and zh-Hant |
| `ipad-13/` | 2752×2064, light | App Store iPad 13", zh-Hans and zh-Hant |
| `play-phone/` | 1320×2868 (`zh-01…07`) | Play phone screenshots, zh-CN, zh-TW, zh-HK |
| `play-feature-graphic-zh-CN/TW/HK.png` | 1024×500 | Play feature graphic: 魔方 / 魔術方塊 / 扭計骰 tagline |

Making them found two Chinese-UI bugs, fixed for 1.0.13: the Kociemba solution
phases showed English names (`analyzePhases.ts` now gives each phase an `id`,
translated as `solve.phase.*`), and the paint page's 重置 button wrapped one
character per line.

## Current listing (read 2026-12-17)

### App Store — 1.0.12, English only

| Field | Text | Length |
|---|---|---|
| Name | Cubist – Rubik's Cube Solver | 28/30 |
| Subtitle | Scan, solve, learn | 18/30 |
| Keywords | rubik,cube,solver,puzzle,3x3,2x2,scrambler,tutor,kociemba,cfop,speedcube,timer | 78/100 |
| Category | Education, Utilities | |

Keyword problems: `rubik` is the trademark (6A: drop it); `cube` and `solver`
repeat the name; `timer` is not a feature and `cfop` is not what the app
teaches (2.3.7); 22 characters unused.

No zh-Hans or zh-Hant localization: the China, Taiwan and Hong Kong pages show
the English text. Ratings: US 2 (2.5), NZ 1 (5.0), others none.

### Google Play — 9 (1.0.11), en-US

| Field | Text | Length |
|---|---|---|
| Title | Cubist – Cube Solver & Tutor | 28/30 |
| Short description | Scan, paint or scramble a cube. Get the solution. Learn the beginner method. | 76/80 |
| Full description | starts "Cubist is a free Rubik's Cube solver and tutor for 2×2 and 3×3 cubes." | 1804/4000 |
| Website | http://zcsstar.github.io/rubik-cube/ (app-ads.txt domain) | |

The zh-CN and zh-TW pages look like Google's machine translation of en-US (the
title stays English).

## Search rank, App Store (rank.py, 2026-12-17, before any change)

| Store | Term | Place |
|---|---|---|
| us | rubik's cube solver | 23 |
| us | rubiks cube | 23 |
| us | cube solver | 27 |
| us | 2x2 cube solver | 24 |
| us | learn rubik's cube | 5 |
| us | rubik's cube tutorial | 8 |
| us | cube timer | – (not a feature) |
| us | cubist | 2 |
| gb | rubiks cube solver | 24 |
| nz | rubik's cube solver | 58 |
| au | cube solver | 179 |
| cn | 魔方 / 魔方还原 / 魔方教程 / 魔方 解法 | – |
| tw | 魔術方塊 / 魔方 | – |
| hk | 扭計骰 / 魔方 | – |

`–` = not in the results Apple returns (up to 200). Re-run a few weeks after the
Chinese pages are live:

```sh
python -I ~/.claude/skills/store-search-standard/scripts/rank.py --ios 6770369409 --play com.cheez.cubist "us:rubik's cube solver" "us:cube solver" "us:2x2 cube solver" "cn:魔方" "cn:魔方还原" "cn:魔方教程" "tw:魔術方塊" "hk:扭計骰"
```

**Google Play, 2026-12-17 (before the listing changes go live):** Cubist is not
in Play's first page of web results (~17–30 apps) for any term above, in us,
gb, nz, au, tw or hk. Re-run with `--play` after the Chinese listings are live.

### 2026-12-23, six days after 1.0.13 and the new pages went live

Before → now. Name, subtitles and keywords stay as they are for 1.0.14: six days
are too few to judge them by.

| Store | Term | App Store | Google Play |
|---|---|---|---|
| us | rubik's cube solver | 23 → 25 | – |
| us | rubiks cube | 23 → 29 | – |
| us | cube solver | 27 → 28 | – |
| us | 2x2 cube solver | 24 → 24 | – |
| us | learn rubik's cube | 5 → 5 | – |
| us | rubik's cube tutorial | 8 → 23 | – |
| us | cubist | 2 → 2 | 1 |
| gb | rubiks cube solver | 24 → 24 | – |
| nz | rubik's cube solver | 58 → 110 | – |
| au | cube solver | 179 → – | – |
| cn | 魔方 | – → – | 11 |
| cn | 魔方还原 | – → 76 | 20 |
| cn | 魔方教程 | – → 107 | 11 |
| tw | 魔術方塊 | – → 118 | – |
| hk | 扭計骰 | – → 6 | – |
| sg | 魔方 | 88 (first check) | 20 |

The Chinese pages are found now, 扭計骰 in Hong Kong best of all. For January:
`rubik's cube tutorial` in the US and `rubik's cube solver` in New Zealand have
dropped; see whether they come back.

## English text — approved by the owner 2026-12-17, in App Store Connect 1.0.13

Name stays `Cubist – Rubik's Cube Solver` (6A) in all three English
localizations. Words never repeat the name or the localization's subtitle; the
three keyword lists share no word.

| Localization (searched in) | Subtitle | Keywords |
|---|---|---|
| en-US (US) | Beginner Tutorial, 3x3 & 2x2 (28) | puzzle,scrambler,kociemba,speedcube,magic,learn,camera,scan,steps,guide,algorithm,pocket,3d,offline (99) |
| en-GB (UK, AU, NZ) | Scan, Solve & Learn 3x3, 2x2 (28) | colour,unscramble,helper,brain,teaser,logic,twisty,photo,paint,stuck,calculator,maths,kids,trainer (98) |
| en-AU (AU, NZ, UK) | Beginner Tutorial, 3x3 & 2x2 (28) | cubing,practice,cases,oll,pll,cross,corners,edges,lbl,shortest,optimal,simulator,visualiser,easy (96) |

## Chinese text — approved by the owner 2026-12-17, in App Store Connect 1.0.13

### App Store zh-Hans (searched in China, Singapore and the US)

| Field | Text | Length |
|---|---|---|
| Name | Cubist 魔方还原：三阶二阶解法教程 | 20/30 |
| Subtitle | 拍照识别，一步步还原，学会层先法 | 16/30 |
| Keywords | 公式,口诀,复原,解魔方,教学,口袋,扫描,相机,计算器,求解器,新手,步骤,3D,魔术方块,益智,解谜,离线,练习,演示,算法,入门,十字,顶层,底层,图解,自学,儿童,学生,拼图,逻辑,小白,速成 | 100/100 |

No word repeats the name or subtitle. 魔方 itself is in the name; 解魔方 and
魔术方块 are what people type as whole words.

### App Store zh-Hant (searched in Taiwan, Hong Kong and the US)

| Field | Text | Length |
|---|---|---|
| Name | Cubist 魔術方塊還原：扭計骰解法教學 | 21/30 |
| Subtitle | 拍照辨識，一步步還原，學會層先法 | 16/30 |
| Keywords | 魔方,公式,口訣,復原,解魔方,教程,口袋,掃描,相機,計算機,求解器,新手,步驟,3D,益智,解謎,離線,練習,示範,演算法,入門,十字,圖解,自學,兒童,學生,拼圖,邏輯,二階,三階,攻略,零基礎 | 100/100 |

Taiwan says 魔術方塊, Hong Kong 扭計骰; 魔方 is common to both.

### Google Play

| Listing | Field | Text | Length |
|---|---|---|---|
| en-US | Short description | 3x3 & 2x2 cube solver: scan your cube, solve it step by step, learn the method | 78/80 (approved, 4A) |
| zh-CN | Title | Cubist 魔方还原：三阶二阶解法教程 | 20/30 |
| zh-CN | Short description | 拍照或涂色输入你的魔方，3D 动画一步步还原；跟着入门教程和练习，学会层先法和魔方公式。离线可用，无需注册。 | 54/80 |
| zh-TW | Title | Cubist 魔術方塊還原：扭計骰解法教學 | 21/30 |
| zh-TW | Short description | 拍照或塗色輸入你的魔術方塊，3D 動畫一步步還原；跟著入門教學和練習，學會層先法和公式。可離線使用，免註冊。 | 54/80 |
| zh-HK | Title | Cubist 扭計骰還原：魔術方塊解法教學 | 21/30 |
| zh-HK | Short description | same as zh-TW | 54/80 |

Play full descriptions: zh-CN uses the zh-Hans text below, zh-TW and zh-HK the
zh-Hant text. Hong Kong's title leads with 扭計骰, Taiwan's with 魔術方塊.

### Description, zh-Hans (App Store and Play zh-CN)

```
Cubist 是一款免费的魔方还原和教学 App，支持三阶和二阶（口袋）魔方。

魔方打乱了还不回去？用相机拍下每一面，或者在展开图上涂色，Cubist 几秒内给出一步步的还原步骤。3D 魔方逐步演示每一次转动，可以自动播放，也可以按自己的节奏一步一步看。

功能
• 三阶魔方求解：Kociemba 两阶段算法，22 步以内还原
• 二阶口袋魔方求解：任何打乱都能解
• 3D 魔方演示：旋转、缩放，看清每一步
• 拍照识别：对准每个面拍一张，自动读出颜色
• 涂色输入：在平面展开图上点选颜色，手动输入也很快
• 入门教程：七个短步骤学会三阶层先法（白色十字、白色角块、中层棱块、顶层），三个步骤学会二阶
• 练习模式：亲手做教程里的情形，还原后 App 会确认
• 两种解法："快速"给出最短步骤；"入门"按 十字 → 第一层 → 中层 → 顶层 分段讲解
• 中文和英文界面
• 离线可用：装好之后随时随地都能用

隐私
无需注册，不用账号。魔方照片只在手机上处理，不会上传。
```

### Description, zh-Hant (App Store and Play zh-TW, zh-HK)

```
Cubist 是一款免費的魔術方塊（扭計骰）還原與教學 App，支援三階和二階（口袋）方塊。

方塊打亂了轉不回去？用相機拍下每一面，或在展開圖上塗色，Cubist 幾秒內給出一步步的還原步驟。3D 方塊逐步示範每一次轉動，可以自動播放，也可以照自己的步調一步一步看。

功能
• 三階求解：Kociemba 兩階段演算法，22 步以內還原
• 二階口袋方塊求解：任何打亂都能解
• 3D 示範：旋轉、縮放，看清每一步
• 拍照辨識：對準每一面拍一張，自動讀出顏色
• 塗色輸入：在平面展開圖上點選顏色，手動輸入也很快
• 入門教學：七個短步驟學會三階層先法（白色十字、白色角塊、中層邊塊、頂層），三個步驟學會二階
• 練習模式：親手做教學裡的情形，還原後 App 會確認
• 兩種解法：「快速」給出最短步驟；「入門」按 十字 → 第一層 → 中層 → 頂層 分段講解
• 中文和英文介面
• 可離線使用：安裝後隨時隨地都能用

隱私
免註冊，不需要帳號。方塊照片只在手機上處理，不會上傳。
```

The app's own interface is English and Simplified Chinese; the zh-Hant pages
are store text only, which is why they say 中文 rather than 繁體中文.

## Rating prompt (3A)

`src/review/`: the system prompt via `@capacitor-community/in-app-review`
(AppStore.requestReview / Play In-App Review). Asked when a task completes (a
solution played to the end, a Practice case solved), from the third completed
task, never in the first day after install, at most once per 120 days; that
moment then gets no interstitial. Ships with the next build on both platforms.

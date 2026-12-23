# EGK BINGO — VPS版

Node.js 22以上・外部npmパッケージ不要。Ubuntu 24.04等のVPS向け。
既存のビンゴとは独立した新規システムです。保存データの互換性はありません。

## 1. ローカル動作確認

Linux/macOS：
```bash
ADMIN_KEY='change-this-local-test-key' node server.mjs
```

Windows PowerShell：
```powershell
$env:ADMIN_KEY = 'change-this-local-test-key'
node server.mjs
```

http://127.0.0.1:8788/admin を開きます。ローカル用キーを本番で使わないでください。

## 2. XServer VPSへインストール

Node.js 22以上をシステム全体（/usr/bin/node 等）へインストール済みのUbuntuを前提とします。
XServer VPSパネルでパケットフィルターを有効にし、SSHとWeb（TCP 80/443）を許可してください。
SSH接続後、以下のコマンドでGitHubから取得します。

```bash
sudo apt update
sudo apt install -y git
git clone https://github.com/EggKingdom-Staff/bingo.git
cd bingo
node --version
```

Node.js 22以上を確認してから、以下を実行します。

```bash
sudo apt update
sudo apt install -y nginx openssl certbot python3-certbot-nginx
sudo bash deploy/install.sh
sudo systemctl status egk-bingo --no-pager
sudo grep '^ADMIN_KEY=' /etc/egk-bingo.env
```

発行された管理キーは主催者だけで保管してください。再インストールでも保持します。
Node.js本体はインストールスクリプトで自動導入しません。

### ドメイン・HTTPS

DNSのAレコードを新VPSのIPv4アドレスへ向けます。
以下は bingo.eggkingdom.com を新VPSに切り替える例です。既存サイトを残す場合は
別ドメイン（例 bingo2.eggkingdom.com）をDNS・設定ファイルの両方に指定してください。
既存サイトを切り替える前に、影響を確認してください。

```bash
sudo install -m 644 deploy/nginx.conf /etc/nginx/sites-available/egk-bingo
sudo ln -s /etc/nginx/sites-available/egk-bingo /etc/nginx/sites-enabled/egk-bingo
sudo nginx -t
sudo systemctl reload nginx
sudo certbot --nginx -d bingo.eggkingdom.com
```

VPS側のファイアウォール・セキュリティグループで TCP 80/443 を許可します。
8788はループバック専用です。公開不要です。
DNS反映と証明書発行後、https://bingo.eggkingdom.com/admin を開きます。
本番の管理セッションはHTTPS専用です。HTTPではログイン維持できません。

## 3. 運営

1. 主催者画面へ管理キーでログイン。
2. 大会名とテーマを指定して大会を作成。標準、パーティー・懇親会、打ち上げ、忘年会、新年会、交流会・歓迎会、誕生日会、クリスマスの8種類。既存大会も管理画面からテーマ変更でき、参加者とOBSへ同期します。
3. 参加URLを配布。参加者は表示名で登録。カードが自動生成されます。
4. 景品名・数量・写真（PNG/JPEG/WebP、500KB以下）を登録。景品管理画面から名前・総数量・写真を変更、未当選景品を削除できます。数量は当選済み数を下回れず、当選済み景品は削除不可です。
5. 「受付終了・開始」から本番へ。開始後は新規参加不可。
6. 「数字を抽選」を押す。1〜99の番号は重複なし。カードへ自動反映。
7. 「景品スロット抽選」で、ビンゴ達成済み・未当選者の中から1人、
   在庫が残っている景品種類から1つをランダム選択。または指定した景品から、当選者のみをランダム抽選。（一人一景品、同時当選は区別なし）
8. 全抽選終了後は「大会終了」。終了後でも景品抽選はできます。

新規カードの各列は1〜20、21〜40、41〜60、61〜80、81〜99から発行します。旧75番号版の登録済みカードと抽選履歴は保持し、抽選範囲を99まで拡張します。
カードは5×5・中央FREE、縦横斜めのうち1列でBINGO。
カードはそのブラウザのローカルストレージと匿名トークンで復元します。
ブラウザデータ削除や別端末への移動では復旧できません。
表示名だけの参加方式であるため、本人認証や複数端末からの重複参加防止はありません。
景品は当選記録のみ。ギフトコードの送付や配送は主催者が別途行います。

### OBS

大会管理画面の「OBS URLをコピー」を押し、ブラウザソースに貼り付けます。
推奨サイズ1920×1080。背景込みの配信用画面です。ビンゴ・景品確定時にお祝い演出が表示されます。音はありません。
番号・景品抽選はサーバー側で確定し、各画面が1.5秒間隔で取得して演出します。
ネットワーク状況により画面間で演出の開始時刻が多少異なります。
参加上限は1大会500名（実装上の制限であり、負荷試験による保証ではありません）。

## 4. データ保護・更新

データ： /var/lib/egk-bingo/events.json
管理キー・設定： /etc/egk-bingo.env
この2ファイルは非公開でバックアップしてください。
旧版のフォルダやデータはこのシステムの対象外です。
更新時はリポジトリ内で以下を実行します。

```bash
git pull --ff-only
sudo bash deploy/install.sh
```
再起動で大会・番号・カード・当選情報は保持しますが、管理者は再ログインが必要です。

```bash
sudo journalctl -u egk-bingo -n 80 --no-pager
sudo systemctl restart egk-bingo
```

## 5. テスト

```bash
npm test
```

管理者認証、カード作成、締切、99番号の重複防止、BINGO自動判定、
景品重複当選防止、匿名トークン非公開、データ復元をHTTP API経由で検証します。
実VPS・HTTPS接続・OBS表示・大人数での負荷は導入後に確認してください。

### テーマイラスト
8種類のオリジナルイラストは `public/theme-art.webp` に同梱しています。テーマ選択、イベント見出し、参加受付、配信、トップ画面に表示されます。外部画像サービスへの接続は不要です。

背景イラストは静止表示し、見出しに小さな光が揺れる演出を加えています。景品画像は専用URLで取得し、画像変更時にURLを更新します。数字抽選では回転リングと徐々に減速する演出、景品抽選ではスロット演出が適用されます。OSの視覚効果軽減設定（prefers-reduced-motion）にも対応します。

### 景品スロット
「全景品からランダム」が初期選択です。残りがある景品の種類から等確率で1種類、未当選のビンゴ達成者から等確率で1名を選びます。景品指定時はその景品を固定します。抽選時点で結果を保存し、約15秒間は次の景品抽選を受け付けません。
主催者・参加者・OBSに共通の筐体演出（自動レバー、3Dリール、順次停止、液晶告知）を配信します。赤金の「激熱」が75%、虹色の「超激熱」が25%で、景品や当選確率に影響しません。通信遅延によりわずかな表示差が生じます。動きを減らす設定では回転とカットインを省略します。

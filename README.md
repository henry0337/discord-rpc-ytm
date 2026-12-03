# Discord RPC for YouTube Music

Hiển thị bài đang nghe trên **YouTube Music (web)** thành Rich Presence trên **Discord desktop**
(dạng "Listening to YouTube Music", có ảnh bìa và thanh tiến trình), và video đang xem trên **YouTube** dạng
"Watching" (xem [Watching: xem video](#watching-xem-video)). Hỗ trợ Chromium và Firefox.

```
music.youtube.com ──► content script ──► background ──► Native Messaging ──► host (Node) ──► Discord IPC
```

Trình duyệt không thể nói chuyện trực tiếp với Discord, nên cần một chương trình nhỏ chạy trên máy
(**native host**) làm cầu nối. Extension tự khởi động host khi bạn bắt đầu phát nhạc.

> Hiện chỉ hỗ trợ Windows và Discord desktop (chưa hỗ trợ Discord Web).

## Cài đặt (dành cho phát triển)

Yêu cầu: Node.js 22+, [pnpm](https://pnpm.io) và Discord desktop đang chạy.

```powershell
pnpm install
pnpm build
pnpm run install-host      # đăng ký host với Chrome, Edge, Chromium, Brave và Firefox (HKCU)
```

Sau đó nạp extension:

- **Chrome / Edge / Brave:** mở `chrome://extensions`, bật Developer mode, **Load unpacked**, chọn `dist/chrome`.
- **Firefox:** mở `about:debugging` → This Firefox → **Load Temporary Add-on**, chọn `dist/firefox/manifest.json`.

Mở `music.youtube.com`, phát một bài hát. Bấm icon extension để xem trạng thái host, Discord và bài đang phát.

Gỡ đăng ký host: `pnpm run uninstall-host`.

## Popup và cài đặt

Bấm icon extension để mở popup:

- Công tắc **On/Off** ở góc trên: tắt thì không hiện gì lên Discord.
- Hai viên thuốc trạng thái (**Helper**, **Discord**); khi lỗi có khung giải thích kèm lệnh để sửa.
- Thẻ **On Discord (Preview)** vẽ giống activity thật (ảnh bìa, tên bài, tác giả, thanh tiến trình, nút).
  Tên bài dài bị cắt bằng "…"; rê chuột vào để xem đầy đủ.
- **Button language**: ngôn ngữ nhãn nút (mặc định theo trình duyệt).
- **Troubleshooting → Copy diagnostics**: copy trạng thái (phiên bản, trình duyệt, cài đặt, kết nối, bài đang
  phát) để dán vào báo lỗi. Không chứa link.

Một số hành vi được cố định, không có công tắc:

- **Phần hiện cạnh tên bạn** trong danh sách thành viên luôn là tên tác giả. Dòng "Listening to …" trên thẻ profile
  thì Discord luôn điền tên ứng dụng đặt trong Developer Portal ("Listening to YouTube Music").
- **Thanh tiến trình** và **nút "Play on YouTube Music"** luôn bật (thanh tiến trình chỉ hiện khi đang phát).
- **Tên gốc**: với bài có tên ngoài chữ Latin, YouTube Music viết "tên gốc - bản Latin"
  (vd. `ひとひら - Hitohira`); extension chỉ hiện tên gốc (`ひとひら`). Chỉ cắt khi phần sau dấu " - " toàn chữ
  Latin và không phải nhãn phiên bản (Live, Instrumental, TV Size, Remix…); ghi chú trong ngoặc như
  `(Remastered)` được giữ lại. Đây là quy tắc đoán, logic ở `src/extension/track/originalTitle.ts`.
  Cũng với bài có tên ngoài chữ Latin, phần "(feat. …)" mà YouTube Music tự thêm vào tên bài (viết
  theo ngôn ngữ giao diện nên không đọc được) được lấy từ bản tiếng Anh của cùng dữ liệu, bỏ khỏi tên bài và
  nối tên collaborator vào dòng tác giả: `ピュア - Pure (cùng với Eriko Hashimoto)` thành tên bài `ピュア`, dòng 2
  `PAS TASTA, Eriko Hashimoto` (bỏ qua tên đã có trong danh sách tác giả). Tốn thêm một request cho mỗi bài như vậy.
  Logic ở `src/extension/track/credit.ts`.
- **Tên gốc của nhạc Nhật**: YouTube Music viết tên tác giả, tên bài và tên album theo ngôn ngữ giao diện
  (`Kaya Mizuki`, `SHONAN NO KAZE`), còn ở tiếng Nhật thì là tên gốc (`水樹カヤ`, `湘南乃風`). Bài có tên chứa
  kana được hỏi thêm bản tiếng Nhật (`hl=ja`) và dùng tên trong đó, sau khi kiểm tra cùng bài và cùng ID kênh
  tác giả. Tác giả đứng đầu của bài như vậy được nhớ trong `storage.local` (khóa `nativeChannels`); từ bài kana
  thứ hai, các bài khác của họ (kể cả tên chữ Latin hay chỉ có chữ Hán, vd. `Grand Blue`) cũng dùng tên tiếng Nhật.
  Không áp dụng cho nhạc khác: hỏi tiếng Nhật cho nghệ sĩ phương Tây sẽ ra `テイラー・スウィフト`. Tốn thêm một
  request cho mỗi bài như vậy. Logic ở `src/extension/track/nativeNames.ts` và `nativeChannels.ts`; chạy
  `node scripts/probe.mjs "<từ khóa>"` để xem YouTube Music đặt tên một bài thế nào ở nhiều ngôn ngữ.

Cài đặt lưu trong `storage.local` của extension. Logic quyết định popup hiện gì nằm ở
`src/extension/popup/popupModel.ts`; `src/extension/popup/popup.ts` chỉ biến nó thành DOM.

## Cách hiển thị trên Discord

- **Dòng 1:** tên bài. **Dòng 2:** các tác giả nối bằng ", " (không dùng "và"/"&" theo ngôn ngữ giao diện).
- **Bấm vào dòng tác giả:** mở kênh của tác giả **đầu tiên** trên YouTube Music, nếu tác giả đó có kênh.
  Discord chỉ cho một link cho cả dòng nên không gắn link riêng cho từng tên được.
- **Bấm vào ảnh bìa:** mở playlist đang phát nếu tên playlist đang được hiện (xem bên dưới), không thì mở trang album,
  nếu bài có album. Playlist riêng tư chỉ chính bạn mở được.
- **Rê chuột vào ảnh bìa:** ưu tiên tên playlist đang phát, chỉ khi đó là playlist do người dùng tạo (ID bắt đầu bằng
  `PL`); không có thì hiện tên album của bài; không có nữa thì không hiện gì.
  Lưu ý: ID không cho biết playlist của ai, nên playlist công khai của người khác cũng được tính. Radio, "Nhạc đã thích"
  và mọi danh sách do YouTube Music tự tạo đều không được tính là playlist. Chỉ biết playlist **đang phát**: bài nằm trong
  playlist của bạn nhưng đang phát từ nơi khác (trang album, tìm kiếm...) thì hiện tên album. Discord dùng cùng `large_text` này làm dòng thứ 3 dưới tên tác giả của activity
  kiểu Listening, nên dòng thứ 3 cũng xuất hiện khi có tên.
- **Icon nhỏ ở góc dưới phải ảnh bìa:** Play khi đang phát, Pause khi tạm dừng; rê chuột vào để xem chữ "Playing"/"Paused"
  (theo ngôn ngữ của extension). Đây chỉ là biểu tượng trạng thái: Discord không cho bấm vào nó để điều khiển nhạc.
  Icon không có ảnh bìa thì không hiện. Các ảnh (Play, Pause và hai bản live) nằm ở `assets/` và được Discord tải qua link
  `raw.githubusercontent.com/.../master/assets/`, nên chỉ hiện sau khi chúng có trên nhánh `master` của repo công khai.
- Quảng cáo (tài khoản không có Premium) **không** hiện lên Discord.
- Danh sách tác giả và album lấy từ API nội bộ `youtubei/v1/next` của YouTube Music, gọi từ chính trang
  (`src/extension/page/page.ts`). API này không công khai và có thể đổi; khi gọi lỗi, extension quay về tên tác giả
  của `mediaSession` và bỏ các link.

## Watching: xem video

Ngoài "Listening to" cho bài hát, activity chuyển sang kiểu **Watching** (Discord type 3) khi bạn đang xem **video**:

- **YouTube (`www.youtube.com`):** mọi video đều là Watching. Tên video, tên kênh (bấm vào dòng tác giả sẽ mở kênh trên
  YouTube), thời lượng và ảnh bìa (thumbnail) lấy từ player của trang (`getPlayerResponse().videoDetails`); không gọi API
  `next` của YouTube Music. Tên video được giữ nguyên như người đăng viết (không áp dụng quy tắc "tên gốc" của bài hát).
  Nút thứ nhất là **"Watch on YouTube"** (dịch theo cùng ngôn ngữ với các nhãn khác), nút thứ hai vẫn là GitHub Repository.
- **YouTube Music:** chỉ khi bài có **cả hai** bản Bài hát và Video (thanh player hiện công tắc *Song | Video*) **và**
  đang chọn **Video**. Chọn lại **Song** thì activity về "Listening to" ngay. Bài không có công tắc (chỉ có bản âm thanh,
  hoặc là video tải lên không có bản âm thanh) luôn là Listening. Nhận diện bằng các thuộc tính của `ytmusic-av-toggle`
  (`audio-only-playback-available`, `selected-item-has-video`, `is-video-playback-mode-selected`); logic ở
  `src/extension/track/watching.ts`.
- Video không gắn album/playlist nên không có link ở ảnh bìa và không có chữ hiện khi rê chuột vào ảnh.
- Thanh tiến trình, icon Play/Pause và cách chọn tab đang phát giống bài hát. Quảng cáo vẫn không hiện.
- **Video phát trực tiếp** (`isLive`) không có thời lượng nên không có thanh tiến trình. Thay vào đó Discord chỉ hiện
  đồng hồ **đã live được bao lâu**, tính từ giờ bắt đầu thật của buổi live (`microformat.playerMicroformatRenderer
  .liveBroadcastDetails.startTimestamp`); chỉ gửi mốc bắt đầu, không gửi mốc kết thúc. Đồng hồ vẫn chạy khi bạn tạm dừng
  vì buổi live vẫn tiếp diễn. Áp dụng cả trên **YouTube Music**, ở chế độ Video lẫn Song: player ở đó cũng báo `isLive`,
  nhưng không có giờ bắt đầu, nên extension hỏi thêm API `player` một lần cho mỗi buổi live, với client web của YouTube
  (client của YouTube Music không trả trường này). Discord hiển thị theo giờ:phút:giây nên buổi live dài vài ngày sẽ hiện số giờ lớn
  (vd. `720:12:03`). Nếu player không báo giờ bắt đầu thì không hiện đồng hồ. Icon ở góc ảnh bìa là icon Play/Pause có
  **viền đỏ** (`live-play.png`, `live-pause.png`), rê chuột hiện "On Live" (theo ngôn ngữ, vd. "Đang phát trực tiếp").
- Chưa kiểm tra: Shorts.
- **Hai application Discord:** Discord ghi tên application vào dòng "Listening to …" / "Watching …", nên bài hát dùng
  application "YouTube Music" và video dùng application "YouTube" ("Watching YouTube"). Host giữ hai kết nối IPC và chỉ
  để một bên hiện activity: khi đổi loại, bên kia được xóa (`src/host/discord/activityRouter.ts`). Discord chỉ được coi
  là đã kết nối khi cả hai kết nối đều sẵn sàng. Application ID của cả hai nằm trong `src/host/main.ts`.

## Nút "Play on YouTube Music"

Activity có thêm một nút mở bài hát trên `music.youtube.com`, và nút thứ hai **"GitHub Repository"** trỏ tới
`https://github.com/henry0337/discord-rpc-ytm` (Discord cho tối đa hai nút; link cố định, nhãn dịch theo cùng
ngôn ngữ với nút phát, và nút này là nút duy nhất khi không đọc được `videoId`). Lưu ý:

- Discord **không hiện các nút của chính bạn**, chỉ người khác xem profile mới thấy. Để kiểm tra, mở popup
  của extension: dòng *Button* hiện đúng nhãn và link sẽ gửi cho Discord.
- Ngôn ngữ nhãn nút mặc định theo **ngôn ngữ giao diện của trình duyệt**. Discord không cung cấp
  ngôn ngữ của người dùng cho extension, nên nếu Discord của bạn dùng ngôn ngữ khác trình duyệt, hãy chọn
  ngôn ngữ trong popup (*Button language*).
- Các ngôn ngữ hỗ trợ nằm trong `src/shared/i18n.ts`: English, Tiếng Việt, 日本語, 한국어, 简体中文, 繁體中文
  (nhãn tối đa 32 ký tự, test kiểm tra điều này). Ngôn ngữ chưa có sẽ dùng tiếng Anh. Thêm ngôn ngữ mới chỉ cần
  thêm một dòng vào bảng đó.
- `videoId` được đọc từ player của trang bằng một script chạy trong world chính (`world: "MAIN"`,
  cần Chrome 111+ / Firefox 128+). Nếu không đọc được thì nút phát sẽ không hiện.

## Phát triển

| Lệnh | Việc làm |
|---|---|
| `pnpm test` | Chạy unit test (Node test runner, không cần cài thêm gì) |
| `pnpm typecheck` | Kiểm tra kiểu TypeScript |
| `pnpm build` | Build host và hai bản extension vào `dist/` |

Log của host nằm ở `%TEMP%\ytm-discord-rpc-host.log`.

### Cấu trúc mã nguồn

Mỗi thư mục gom các file theo một trách nhiệm; test nằm cạnh file nó kiểm tra.

```
src/
├── extension/
│   ├── page/         script chạy trong world chính của trang: đọc player YouTube Music
│   ├── content/      content script: nhận dữ liệu từ page, tính vị trí phát, báo trạng thái
│   ├── background/   service worker: chọn tab đang phát, dựng Track và gửi tới host
│   ├── popup/        popup: giao diện, model hiển thị và chẩn đoán
│   ├── track/        logic thuần về bài hát/video: tên gốc, credit, kênh, trạng thái player, nhận diện Watching
│   ├── api.ts        truy cập API extension (chrome / browser)
│   └── status.ts     kiểu thông điệp giữa background và popup
├── host/
│   ├── index.ts, main.ts   điểm vào của native host
│   ├── discord/      kết nối Discord, dựng activity, điều khiển presence
│   ├── messaging/    đọc/ghi Native Messaging và kiểm tra thông điệp từ extension
│   └── install/      đăng ký host với trình duyệt (registry, launcher, manifest)
└── shared/           mã dùng chung cho extension và host: protocol, i18n, settings, hiển thị
```

## Ghi chú

- ID extension Chromium được cố định bởi trường `key` trong `src/extension/manifest.base.json`
  (một test kiểm tra nó khớp với `CHROMIUM_EXTENSION_ID`). Khi đưa lên Chrome Web Store, store sẽ cấp ID
  riêng: chạy `node dist/host/host.cjs --install --extension-id=<ID>` để cho phép ID đó.
- Application ID của hai application Discord (YouTube Music, YouTube) nằm trong `src/host/main.ts`.

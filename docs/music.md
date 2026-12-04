# 音乐卡片配置

配置文件：项目根目录 `_config.yml` 中的 `music`。无需修改主题源码，也无需另装播放器。

## 全局播放

```yaml
music:
  enable: true
  api: https://api.injahow.cn/meting/?server=:server&type=:type&id=:id&r=:r
  timeout: 12000
  global:
    enable: true
    title: 随身听
    id: '你的网易云歌单ID'
    type: playlist
    autoplay: false
    volume: 0.5
    loop: all
    order: list
    list_folded: true
    list_max_height: 240px
```

- `id`：填纯数字 ID，建议用引号包裹；也可填带 `id=` 的完整网易云链接。歌单、歌曲、专辑分别在链接的 `playlist?id=…`、`song?id=…`、`album?id=…` 中取 ID。`163cn.tv` 这类短链接需要先在浏览器中打开，复制展开后的完整链接。
- `type`：歌单用 `playlist`，单曲用 `song`，专辑用 `album`。填写完整链接时也要设置对应类型。
- `autoplay`：默认 `false`。设为 `true` 后浏览器仍可能阻止自动播放，需要用户点击播放。
- `volume`：0–1；APlayer 会记住访客自己调整过的音量。
- `loop`：`all` 列表循环、`one` 单曲循环、`none` 不循环；`order`：`list` 顺序、`random` 随机。
- `list_folded`：是否默认收起歌单；`list_max_height`：展开后歌单的最大高度。
- `global.enable: false`：关闭全局卡片，文章卡片仍可使用。`music.enable: false`：关闭本功能。

全局卡片在头图下方，滚动后吸附在视口顶部。Butterfly 的 PJAX 已开启，通过站内普通链接切换页面时保留同一个全局播放器；手动刷新、外部跳转会重新加载。

`id` 留空时，卡片显示“暂未添加音乐”，不会请求示例歌单。

## 文章插入

在文章正文空行处插入，替换下面的 ID：

```text
{% music "歌曲ID" "song" "这首歌推荐给你" %}

{% music "歌单ID" "playlist" "写代码时听的歌" %}

{% music "专辑ID" "album" "专辑推荐" %}
```

也可以使用完整链接：

```text
{% music "https://music.163.com/#/song?id=你的歌曲ID" "song" "文章配乐" %}
```

前两个参数是网易云 ID/完整链接、类型，第三个参数是卡片标题，可省略。类型省略时默认为单曲 `song`。文章音乐默认不自动播放，首页摘要中的卡片不会初始化播放器。

已有标签也可以继续使用，例如：

```text
{% meting "歌曲ID" "netease" "song" "listfolded" %}
```

已有 `{% aplayer %}` / `{% aplayerlist %}` 直链播放器同样纳入播放优先级管理。Meting 标签的 `fixed` / `mini` 不使用，播放器统一显示为卡片。

## 播放优先级

- 文章音乐开始播放：暂停全局音乐和其他文章播放器。
- 文章音乐播放期间：点击全局播放不会打断文章，提示“文章音乐优先播放”。
- 文章音乐暂停、播放结束、失败或离开文章：恢复之前正在播放的全局音乐；原本暂停的全局音乐保持暂停。
- 切换文章歌曲时有 200 毫秒的恢复延迟，避免全局音乐短暂抢播。

## 网易云接口

静态博客通过兼容 Meting 的接口取得歌名、封面、音频及歌词，再交给 APlayer 播放。`music.api` 中的 `:server`、`:type`、`:id`、`:r` 会自动替换。接口需返回数组：

```json
[{"name":"歌名","artist":"歌手","url":"https://…/song.mp3","pic":"https://…/cover.jpg","lrc":"https://…/song.lrc"}]
```

默认使用 [injahow/meting-api](https://github.com/injahow/meting-api) 的公共接口，服务可用性取决于第三方。可以将 `music.api` 替换为自己的 HTTPS Meting 兼容服务（必须允许博客域名的 CORS 请求）；不要把网易云账号 Cookie 或服务端密钥写入公开配置。配置会随网页公开。

部分歌曲因版权、地区、VIP 限制或接口故障无法播放；卡片提供重试，全局卡片还提供网易云收听链接。没有可用接口时，博客其他功能正常使用。

如果出现 `An audio error has occurred`，说明音频加载或解码失败，并不代表歌单 ID 有误。旧接口 `api.i-meto.com` 可能正常返回歌单，但其音频地址返回 404。需要检查最终音频响应，而不只是歌单接口是否返回 200。当前播放器遇到音频错误会暂停并提供重试，不会不断自动跳歌。

## 本地预览

修改配置后重启 Hexo：

```sh
npm run clean
npm run build
npm run server
```

打开 `http://localhost:4000`。配置 ID 后验证全局播放；在文章插入标签后播放文章音乐，检查全局暂停、优先级提示与恢复。再通过站内菜单切换页面，检查全局播放连续性。

相关官方文档：[APlayer](https://aplayer.js.org/)、[MetingJS](https://github.com/metowolf/MetingJS)、[hexo-tag-aplayer](https://github.com/MoePlayer/hexo-tag-aplayer)。

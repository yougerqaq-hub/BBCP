# BBChannelPlus (BBCP)

BBChannel 的独立 Windows 插件。当前版本为 1.1.6，提供编队、自动周常、录像诊断、缓存管理和插件更新。

[下载正式发布包](https://github.com/yougerqaq-hub/BBCP/releases/latest) · [查看更新日志](https://github.com/yougerqaq-hub/BBCP/blob/changelog/CHANGELOG.md)

请下载文件名以 **-win64.zip** 结尾的版本。它包含匿名 API 限流时的备用检查路径。早期同版本的普通 ZIP 仅支持 API 检查。

## 启动

直接运行 BBCPlus.exe，无需 CMD。首次运行时可选择创建指向 EXE 的桌面快捷方式，两个通道各询问一次。启动时自动接入 Bridge。可在「检查 BBCP 更新」中预览确认弹窗，演示不会下载安装。

## 技能排序

按住技能图标，拖到目标技能左边或右边。竖线和步数表示松手后的插入位置。跨越换人指令导致施放者改变、或破坏条件配对时，红色提示会说明原因，原顺序保持不变。

## 使用范围

这里提供 BBCP 的增量更新包，适用于已配好依赖的插件目录。仓库不包含 BBC 本体、游戏素材、识别样本、第三方运行库、用户配置或录像。无法仅用本仓库从零安装完整运行环境。

- stable 适用于正式版 plugin 目录。
- isolated 适用于隔离测试版 WeeklyTest 目录。该版本有独立的测试路线和数据目录。执行作战会实际消耗 AP。
- 首次手动升级前退出插件，备份原目录，将对应通道的压缩包解压到插件目录。旧版内嵌的 fp.png 和 classes.png 可在本地导出至插件目录的 local-ui 下，保留助战标志及职阶图标。不要混用两个通道。
- 运行时沿用原有的 WebView2、Python、OpenCV、OCR、周常数据和模拟器配置。自动录制可能包含屏幕信息，请自行管理本地文件。

## 检查 BBCP 更新

打开「功能 → 系统功能 → 更新 → 检查 BBCP 更新」。自动检查沿用原开关，开启后启动时及每 15 分钟查询最新正式 Release。点击「下载更新」查看下载进度。校验通过后点击「重启并更新」才会安装。选「稍后再说」可在本次运行中重新打开更新面板继续，直接退出不会安装。新版首次启动自动显示当前版本更新记录。只处理比当前版本高的 v主版本.次版本.修订号。普通提交和预发布不会触发安装。

更新器校验发布地址、包大小、GitHub 提供的 SHA-256、文件清单、通道及版本。信任来源是本仓库的发布权限，未另行做作者签名。下载校验通过并确认重启后安装，安装发生文件替换错误时尝试回滚。更新范围仅有 BBCPlus.exe、Bridge.py 和 weekly/maps104 下的五个插件脚本。

## 缓存与录像

「功能 → 系统功能 → 缓存」显示必要资源及三种可清理数据。必要资源保留原位。默认本地资源目录位于插件目录下的 Cache。首次启动时将旧配置、WebView 用户数据和连接文件迁入受保护的 LocalData。更改目录在下次启动时生效，退出 BBC 和插件后重新启动即可迁移。插件目录仅用 cache-path.txt 记录位置。请勿手工删除整个资源目录。容量额度由必要资源实际大小与各分类上限相加得到，与磁盘可用空间无关。

自动周常开启录制后按场保存，每场最长默认 10 分钟，超时等待下场再录。默认保留最近 3 个录像文件。单场大小和总额度仍生效。清理后目标允许等于上限，填 0 表示超限清理时删除该分类的可清理文件。

在「更新」中点击「版本更新内容」可在线浏览各版本。日志由 changelog 分支维护，仅在打开时读取到内存。检查更新和安装不请求日志，也不将日志写入插件目录。

## 版本发布约定

升版本号并上传 GitHub 时，默认在 GitHub 上完成开发、构建、测试和正式发布。无需修改用户电脑上的安装文件，不生成手动安装包。客户端通过自己的更新设置获取新版。

1. 从最新 main 创建版本分支，修改插件代码、版本号和测试，保留正式版与隔离版的区别。不要上传 BBC 本体、用户数据或本地资源。
2. 单独更新 changelog 分支中的 CHANGELOG.md。按版本、日期和类别记录变更，保留所有历史条目。主分支和两个增量更新包均不携带此文件。
3. 运行 GitHub Actions 的 Windows 检查。确认两种通道均能编译，界面、迁移、录像、清理和更新回滚测试通过，再将验证过的提交合入 main。
4. 直接使用该次云端构建的产物。校验文件列表、版本、通道及 SHA-256，上传两个增量 ZIP 和同次生成的 BBCP-update.json 至 GitHub Release 草稿。确认附件齐全后发布为最新正式版，核对客户端能获取的版本和附件摘要。

## 构建与维护

每次维护同步更新 [CHANGELOG.md](https://github.com/yougerqaq-hub/BBCP/blob/changelog/CHANGELOG.md)，按新增功能、Bug 修复和行为调整分类记录。发布前核对日志中的版本号与程序版本号，并填写发布日期。

在 Windows 上使用 .NET Framework 4.8、Python 3.12 和 Node.js。将 BBCP_WEBVIEW2 指向已有的 WebView2 1.0.2903.40 SDK 引用目录，需含 Core 及 WinForms DLL。默认引用 ../plugin/plus05。

```powershell
python build.py
node tests/ui.js
python -B tests/test113.py
./tests/update.ps1
```

录像测试依赖 numpy 和 OpenCV。测试使用模拟画面和临时数据。更新器测试使用 1.1.5 到 1.1.6 的本地示例，升级版本时同步调整测试版本。

维护时更新版本号及测试，构建并核对 out 中的两个 ZIP。将源码提交到 main，再以相同版本创建正式 Release，同时附上 BBCP-stable-版本号-win64.zip、BBCP-isolated-版本号-win64.zip 和 BBCP-update.json。三个文件全部上传完毕后再公开 Release。备用清单须与两个 ZIP 同次构建。

## [BBC Plus 使用声明](BBC%20Plus%20使用声明%28必读%29.txt)

仅供个人学习与自动化测试交流，严禁商用、付费代装或打包售卖。感谢 BBchannel 及原作者小软绵咩咩。请遵守原版使用声明。

羁绊计算组件使用了 [pikaball/fgo-calc（FGO 最优羁绊组队求解器）](https://github.com/pikaball/fgo-calc) 的代码，并针对本地命令行调用、冠位槽和筛选条件进行了适配。该组件遵循 [GPL-3.0](https://github.com/pikaball/fgo-calc/blob/master/LICENSE)，不适用上述 BBC Plus 使用限制。感谢 pikaball 及项目贡献者。

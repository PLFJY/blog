---
title: Adobe 获取所有软件的离线安装包
date: 2026-12-13T14:48:32.879Z
tags: [adobe]
---

  知周所众，大家下载 Adobe 软件的时候都会被 Creative Cloud 给烦死，什么注册账号、下载速度慢、安装进度卡住不动之类的。而直接去网上找那些网盘资源，我们又经常能下载到类似这样的安装包：

<img class="not-markdown" src="adobe-installer/1797174136994.png" style="height: 400px; width: auto; display: block; margin: 0 auto;">
  
  之前我一直不知道这种安装包到底是怎么来的。我就知道，去各种下载站、博客园什么的地方就能从网盘里捞到。看样子明明是官方的安装器啊，但是我们为啥自己下载就只能从 Creative Cloud 里面走呢？

  于是，经过我苦苦寻找，终于知道了缘由

  实际上，Adobe 官方一直都提供了制作安装包的途径，主要供企业等用户使用，从而提高运维人员批量部署软件的效率。而这些软件的安装资源，本身就存放在 Adobe 官方的 CDN 上

  Creative Cloud 在下载软件的时候，会先获取 Adobe 的产品目录，再根据用户选择的软件、版本、语言和平台，获取对应的安装资源及其依赖，最后交给 Adobe 的安装引擎进行安装

  也就是说，只要我们能够获取产品目录、解析安装资源并下载它们，再配合 Adobe 自己的安装引擎，就可以制作出这样的离线安装包

  而恰好已经有这么几个开源项目把这件事情给做了

  本文介绍的是原版安装资源的获取和打包，软件授权仍然按照 Adobe 原有的方式进行

  ## macOS

  不用那么麻烦，直接用 [X1a0He/Adobe-Downloader](https://github.com/X1a0He/Adobe-Downloader) 就完事了，那里有图形化界面，选择软件、版本、下载和安装一条龙解决

  ## Windows

  Windows 上稍微麻烦一点。因为多年来积累的习惯，我还是倾向于使用文章开头展示的那种独立安装包来安装软件，而且这样也方便我长期保存一些特定版本的软件

  所以接下来授人以鱼不如授人以渔，我直接教你怎么制作这些安装包，而不是直接提供安装包的网盘链接

  ### 准备工作

  首先我们需要的是这个项目：[ckamte/adobe-packager-windows](https://github.com/ckamte/adobe-packager-windows)

  可以直接在 GitHub 下载整个项目的 ZIP 压缩包，也可以使用 Git：

  ```pwsh
  git clone https://github.com/ckamte/adobe-packager-windows.git
  cd adobe-packager-windows
  ```

  然后我们需要安装 Python，我这里用的是 3.15，建议使用 Python 3.12 或更新的版本

  在项目目录下执行以下命令安装依赖：

  ```
  python -m pip install requests tqdm pefile pillow
  ```

  其中 Pillow 是后面处理安装器图标时需要用到的库

  整个项目中，我们主要需要关注两个 Python 脚本：

  | 文件                 | 用途                                                |
  | -------------------- | --------------------------------------------------- |
  | `ccdl-win.py`        | 获取 Adobe 产品目录、下载软件及其依赖、生成安装配置 |
  | `build_installer.py` | 下载并构建 Adobe 安装引擎所需的组件                 |

  前者负责获取软件本体，后者负责准备能够安装这些软件的安装器

  ### 下载软件本体

  首先，我们可以直接运行：

  ```
  python ccdl-win.py -i
  ```

  脚本会通过交互式命令行询问你要下载的软件、版本、语言等信息。其中 `-i` 用于同时下载软件的产品图标，后面制作安装包的时候会用到

  当然，每次都手动输入这些信息还是比较麻烦的，所以这个脚本也提供了相应的命令行参数

  这里是命令行参数及其使用方法：

  ```
  Arguments:
  
  "-l", "--installLanguage"
      指定软件的安装语言，例如 en_US。
      多种语言之间使用英文逗号分隔，all 表示全部语言。
  
  "-o", "--osLanguage"
      指定操作系统语言，例如 en_US。
  
  "-p", "--appPlatform"
      指定应用程序的平台，例如 win64。
  
  "-s", "--sapCode"
      指定需要下载的软件的 SAP Code，例如 PHSP。
      批量下载时，使用英文逗号分隔多个产品代号。
  
  "-v", "--version"
      指定需要下载的软件版本，例如 25.12.4.1089。
  
  "-d", "--destination"
      指定安装资源的保存目录。
  
  "-u", "--urlVersion"
      指定获取 Adobe 产品信息所使用的 API 版本。
      支持 v4、v5、v6，也可以直接填写 4、5、6。
  
  "-A", "--Auth"
      提供 Bearer Token 以进行 Adobe 账号身份验证。
      部分需要账号授权的产品可能需要使用该参数。
  
  "-n", "--noRepeatPrompt"
      下载结束后不再询问是否需要继续下载其他软件。
  
  "-i", "--productIcons"
      同时获取软件的图标资源。
  
  "-x", "--skipExisting"
      跳过已经存在且文件大小符合预期的文件。
      适合中断下载后重新执行命令。
  ```

  也可以通过以下命令查看脚本本身提供的帮助：

  ```
  python ccdl-win.py -h
  ```

  #### 关于 API 版本

  这里有一个比较有意思的地方

  一开始我使用的是 `-u 6`，结果发现 Photoshop 的版本列表中只剩下了最近的两个大版本。我本来还以为 Adobe 已经把旧版本的下载资源给删掉了

  直到我尝试了一下 `-u 4`

  好家伙，从 Photoshop CC 2015.5 一直到当前的最新版，全部都给我列出来了

  Adobe 目前仍然通过不同版本的产品目录 API 提供不同范围的软件信息。至少在本文撰写时，v4 接口可以获取大量历史版本的产品信息，而 v6 接口返回的版本范围则小得多

  所以，如果你是为了下载旧版本或者长期归档软件，建议优先尝试：

  ```
  -u 4
  ```

  当然，具体版本能不能下载，还要看对应的安装资源是否仍然保留在 Adobe CDN 上

  #### 关于软件代号

  Adobe 使用 SAP Code 来标识各个产品，而不是直接使用我们平时所说的软件名称

  下面是一些常用软件对应的代号：

  | 软件              | SAP Code |
  | ----------------- | -------- |
  | Photoshop         | `PHSP`   |
  | Premiere Pro      | `PPRO`   |
  | Media Encoder     | `AME`    |
  | Illustrator       | `ILST`   |
  | After Effects     | `AEFT`   |
  | Audition          | `AUDT`   |
  | InDesign          | `IDSN`   |
  | Lightroom Classic | `LTRM`   |
  | Acrobat           | `APRO`   |

  例如，我想下载 Windows x64 版本的 Photoshop，那么就可以执行：

  ```
  python ccdl-win.py -u 4 -p win64 -s PHSP -i
  ```

  随后脚本会列出 Photoshop 的可用版本，并让我们自行选择

  #### 关于软件版本

  Adobe 软件的年份名称和实际版本号并不完全对应，例如 Photoshop 2024 实际上是 25.x，而 Premiere Pro 2024 则是 24.x

  下面是部分常用软件的版本对应关系：

  | 软件          | 2024 版 | 2025 版 | 2026 版 |
  | ------------- | ------- | ------- | ------- |
  | Photoshop     | 25.x    | 26.x    | 27.x    |
  | Premiere Pro  | 24.x    | 25.x    | 26.x    |
  | Media Encoder | 24.x    | 25.x    | 26.x    |
  | Illustrator   | 28.x    | 29.x    | 30.x    |
  | After Effects | 24.x    | 25.x    | 26.x    |
  | Audition      | 24.x    | 25.x    | 26.x    |

  在下载的时候，脚本可能会显示包含 Build Number 的完整版本号，例如：

  ```
  Photoshop for win64 - 25.12.3.1067
  Photoshop for win64 - 25.12.4.1089
  Photoshop for win64 - 26.0.0.26
  ```

  直接输入对应的完整版本号即可

  如果已经知道需要下载的版本，则可以使用 `-v` 跳过版本选择：

  ```
  python ccdl-win.py -u 4 -p win64 -s PHSP -v 25.12.4.1089 -i
  ```

  #### 关于语言

  如果你希望制作的安装包能够在安装时选择语言，那么建议下载全部语言资源

  例如：

  ```
  -l all
  ```

  如果只需要简体中文和美式英语，也可以这样写：

  ```
  -l en_US,zh_CN
  ```

  常用语言代号如下：

  | 语言     | 代号    |
  | -------- | ------- |
  | 全部语言 | `all`   |
  | 简体中文 | `zh_CN` |
  | 繁体中文 | `zh_TW` |
  | 美式英语 | `en_US` |
  | 英式英语 | `en_GB` |
  | 日语     | `ja_JP` |
  | 韩语     | `ko_KR` |
  | 法语     | `fr_FR` |
  | 德语     | `de_DE` |

  这里建议大家直接使用 `all`，毕竟我们制作的是需要长期保存的安装包，也没必要在安装的时候把语言固定死

  不过对于 Premiere Pro 等软件，下载全部语言也可能包含额外的语音识别语言模型，所以安装包的体积可能会大不少

  如果之前只下载了单一语言，也可以直接在相同目录下重新执行下载命令，将语言改为 `all`，并添加 `-x` 参数。这样脚本会重新生成安装配置，并尝试复用已经完整下载的资源

  #### 完整的下载命令

  现在我们把上述参数全部组合起来

  假设我要下载 Photoshop 2024 的最后一个补丁版本，支持全部语言，平台为 Windows x64，并将其保存在 `E:\Adobe\2024\PHSP` 下，那么完整命令就是：

  ```
  python ccdl-win.py -u 4 -l all -p win64 `
      -s PHSP -v 25.12.4.1089 `
      -d "E:\Adobe\2024\PHSP" -x -n -i
  ```

  这里记得带上 `-i`，把产品图标也一起下载下来

  稍等片刻，脚本就会开始下载软件本体及其所需的依赖组件

  下载完成之后，我们会得到类似这样的目录：

  ```
  PHSP/
  └── products/
      ├── PHSP_25.12.4.1089/
      │   ├── Application.json
      │   └── ...
      ├── ACR_.../
      ├── CCXP_.../
      ├── COSY_.../
      ├── icons/
      │   ├── phsp48x48.png
      │   ├── phsp192x192.png
      │   └── ...
      ├── ...
      └── PHSP-Driver.xml
  ```

  其中：

  - `PHSP` 是 Photoshop 本体
  - `ACR` 是 Adobe Camera Raw
  - `CCXP` 是 CCXProcess 相关组件
  - `COSY` 是 CoreSync 相关组件
  - `icons` 是通过 `-i` 参数下载的产品图标
  - `Application.json` 描述软件的安装资源及其配置信息
  - `PHSP-Driver.xml` 则是提供给 Adobe 安装引擎的产品安装配置

  这些依赖组件都是由脚本根据产品信息自动解析和下载的，不需要我们自己一个个去寻找

  不过到了这里，我们还只有软件的安装资源，缺少真正负责安装这些资源的安装器

  ### 构建安装引擎

  回到刚刚下载的 GitHub 项目的根目录，我们会发现里面有这么几个压缩包：

  ```
  Set-up_v4.7.0.400.zip
  Set-up_v5.2.0.436.zip
  Set-up_v6.1.0.587.zip
  Set-up_6-3-0-207.rar
  Set-up_6-5-0-348.rar
  ```

  这些就是不同版本的 Adobe 安装程序入口及相关资源

  这里需要注意，安装引擎的版本和 Adobe 软件本身的版本是两回事

  例如，Photoshop 2024 的版本是 25.x，而我们完全可以尝试使用 6.x 版本的安装引擎来安装它

  不同版本的安装引擎可能会在应用兼容性、依赖处理、安装逻辑等方面有所区别。一般来说，建议优先尝试较新的安装引擎

  本文以仓库中的 `Set-up_6-5-0-348.rar` 为例

  首先，将其解压到项目的根目录，确保 `Set-up.exe` 和 `build_installer.py` 位于同一目录下

  此时的项目目录大致如下：

  ```
  adobe-packager-windows/
  ├── Set-up.exe
  ├── resources/
  ├── ccdl-win.py
  ├── build_installer.py
  └── ...
  ```

  由于 `Set-up.exe` 是从第三方 GitHub 仓库获取的可执行文件，建议先检查它的数字签名：

  ```
  Get-AuthenticodeSignature .\Set-up.exe
  ```

  顺便检查一下文件版本，别解压错了：

  ```
  (Get-Item .\Set-up.exe).VersionInfo.FileVersion
  ```

  确认签名有效且签名者为 Adobe，文件版本为 `6.5.0.348` 后，再进行下一步

  然后执行：

  ```
  python build_installer.py -p win64
  ```

  这个脚本会通过 `pefile` 读取 `Set-up.exe` 的文件版本信息，例如 `6.5.0.348`，然后从 Adobe 官方 CDN 下载对应版本的 ACCC 安装组件，并将所需文件解压出来

  当然，也可以手动指定版本：

  ```
  python build_installer.py -v 6.5.0.348 -p win64
  ```

  这里顺便附上 `build_installer.py` 的命令行参数：

  ```
  "-v", "--setupVersion"
      指定需要下载的 ACCC 安装组件版本。
      不指定时，自动读取当前目录下 Set-up.exe 的文件版本。
  
  "-p", "--platform"
      指定 ACCC 安装组件的平台，默认为 win64。
  ```

  项目作者还提到，6.x 版本的 Setup 可以配合较新的 ACC 组件使用，例如：

  ```
  python build_installer.py -v 6.11.0.478.6
  ```

  不过如果要混合使用不同版本的组件，需要特别留意 `resources/AdobePIM.dll` 和 `Set-up.exe` 的版本匹配。没有特殊需求的话，我建议先使用完整匹配的组件，再根据实际安装情况决定是否更新安装引擎

  构建完成后，我们会得到以下三个主要部分：

  ```
  Set-up.exe
  packages/
  resources/
  ```

  分别对应安装程序入口、安装所需的基础组件，以及安装程序相关的资源

  可以通过以下命令检查构建结果：

  ```
  Test-Path .\Set-up.exe
  Test-Path .\packages\ApplicationInfo.xml
  Test-Path .\resources\AdobePIM.dll
  ```

  这三个命令都应该返回 `True`

  脚本在下载和解压过程中还会产生一些缓存文件，这些缓存不需要放到最终的安装包中

  ### 组装安装包

  现在我们已经有了软件本体，也有了 Adobe 的安装引擎，接下来只需要把它们放到一起

  假设之前下载的 Photoshop 2024 位于：

  ```
  E:\Adobe\2024\PHSP\
  ```

  将刚刚构建出来的：

  ```
  Set-up.exe
  packages/
  resources/
  ```

  全部复制到这个目录下

  然后进入 `products` 文件夹，将其中的 `PHSP-Driver.xml` 复制一份，并将副本命名为 `Driver.xml`

  这里之所以推荐复制而不是直接重命名，是为了保留脚本生成的原始配置，方便后续重新制作安装包

  最后的目录结构应该是这样的：

  ```
  PHSP/
  ├── packages/
  ├── products/
  │   ├── PHSP_25.12.4.1089/
  │   ├── icons/
  │   ├── ...
  │   ├── PHSP-Driver.xml
  │   └── Driver.xml
  ├── resources/
  └── Set-up.exe
  ```

  不过这里还有一个小问题，由于我们使用的是通用的 Adobe 安装引擎，安装界面默认显示的是 Creative Cloud 的图标，而不是对应软件的图标

  这就是前面下载软件时要加上 `-i` 参数的原因

  Adobe 安装器界面的图标实际上存放在：

  ```
  resources/content/images/
  ├── appIcon.png
  └── appIcon2x.png
  ```

  其中 `appIcon.png` 是普通分辨率的图标，`appIcon2x.png` 则是高 DPI 环境下使用的图标

  在我使用的安装引擎中，这两张图片的尺寸分别为 88×84 和 176×168

  而我们通过 `-i` 参数下载的产品图标位于 `products/icons/` 下，所以只需要找到对应产品的高分辨率图标，根据安装器原有图片的尺寸进行缩放，再替换这两个文件即可

  当然，也可以直接用代码来完成。下面定义一个简单的 PowerShell 函数，利用 Pillow 处理图片：

  ```
  function Set-InstallerIcon {
      param($target, $app)
  
      @'
  import sys
  from pathlib import Path
  from PIL import Image, ImageOps
  
  root = Path(sys.argv[1])
  app = sys.argv[2].lower()
  
  icons = [
      Image.open(p).convert("RGBA")
      for p in (root / "products/icons").glob(f"{app}*.png")
  ]
  icon = max(icons, key=lambda im: im.width * im.height)
  
  for name in ("appIcon.png", "appIcon2x.png"):
      path = root / "resources/content/images" / name
      with Image.open(path) as original:
          size = original.size
      ImageOps.pad(icon, size, Image.Resampling.LANCZOS,
                   color=(0, 0, 0, 0)).save(path)
  '@ | python - $target $app
  
      if ($LASTEXITCODE -ne 0) {
          throw "Failed to set installer icon: $app"
      }
  }
  ```

  直接将上面的代码粘贴到 PowerShell 中执行即可，这个函数会自动选择分辨率最高的产品图标，然后根据原有图片的尺寸生成两种分辨率的图标，同时保留透明背景和宽高比

  有了这个函数，我们就可以用几条命令完成整个安装包的组装

  在 `adobe-packager-windows` 项目根目录下执行：

  ```
  $target = "E:\Adobe\2024\PHSP"
  
  Copy-Item .\Set-up.exe, .\packages, .\resources `
      -Destination $target -Recurse -Force
  
  Copy-Item "$target\products\PHSP-Driver.xml" `
      "$target\products\Driver.xml" -Force
  
  Set-InstallerIcon $target "PHSP"
  ```

  最后双击 `Set-up.exe`，便可以启动 Adobe 原有的安装程序。如果之前下载了全部语言资源，安装器便可以根据产品的安装配置提供相应的语言选项

  是不是看着就很熟悉了？

  没错，这就是本文开头我们在各种下载站见到的那种安装包结构

  至于软件的授权和激活，这里就不展开了

  ### 批量下载

  如果你和我一样，想要把常用的 Adobe 软件全部下载下来，那么自然没有必要一个个去敲命令

  这个项目本身支持批量下载，例如：

  ```
  python ccdl-win.py -u 4 -l all -p win64 `
      -s PHSP,PPRO,AME,ILST,AEFT,AUDT `
      -d "E:\Adobe\Latest" -x -n -i
  ```

  这里有个需要注意的地方：项目的批量模式会自动选择各个软件的最新版本，并将资源放到同一个 `products` 目录中

  如果你希望指定每个软件的具体版本，或者希望每个软件都有自己独立的安装包目录，那么使用 PowerShell 循环会更加方便

  例如，我想要保存一套 Adobe 2024 全家桶：

  ```
  $root = "E:\Adobe\2024"
  
  $apps = [ordered]@{
      PHSP = "25.12.4.1089"
      PPRO = "24.6.8.003"
      AME  = "24.6.5.003"
      ILST = "28.7.10.236"
      AEFT = "24.6.8.003"
      AUDT = "24.6.7.003"
  }
  
  foreach ($app in $apps.Keys) {
      $version = $apps[$app]
  
      Write-Host "`n=== $app $version ===" -ForegroundColor Cyan
  
      python ccdl-win.py -u 4 -l all -p win64 `
          -s $app -v $version `
          -d "$root\$app" -x -n -i
  
      if ($LASTEXITCODE -ne 0) {
          throw "Download failed: $app $version"
      }
  }
  ```

  这样我们只需要维护一个软件代号与版本号的对应表，就可以很方便地批量下载自己需要的软件

  如果指定的版本不再存在于产品目录中，下载器会重新进入交互式版本选择，此时不要直接回车，以免误下载其他版本

  ### 批量组装安装包

  还有一个好消息，就是 Adobe 的安装引擎是可以复用的

  我们没有必要为 Photoshop、Premiere Pro、After Effects 等软件分别下载一遍完全相同的安装引擎，只需要构建一套兼容的安装引擎，然后复制到各个软件的目录中即可

  既然都已经用 PowerShell 批量下载了，那自然也可以用 PowerShell 批量组装

  这里直接复用前面定义的 `Set-InstallerIcon` 函数，如果已经关闭了 PowerShell，需要重新执行一下定义函数的那段代码

  在项目根目录下，确保已经完成了安装引擎的构建，然后执行：

  ```
  $ErrorActionPreference = "Stop"
  
  $engine = (Get-Location).Path
  $root = "E:\Adobe\2024"
  
  $components = @("Set-up.exe", "packages", "resources")
  
  foreach ($item in $components) {
      if (!(Test-Path "$engine\$item")) {
          throw "Missing engine component: $item"
      }
  }
  
  foreach ($app in Get-ChildItem $root -Directory) {
      $target = $app.FullName
      $products = Join-Path $target "products"
      $driver = Join-Path $products "$($app.Name)-Driver.xml"
  
      if (!(Test-Path $driver)) {
          Write-Warning "Missing driver: $target"
          continue
      }
  
      foreach ($item in $components) {
          Copy-Item "$engine\$item" `
              -Destination $target -Recurse -Force
      }
  
      Copy-Item $driver "$products\Driver.xml" -Force
  
      Set-InstallerIcon $target $app.Name
  
      Write-Host "[OK] $($app.Name)" -ForegroundColor Green
  }
  ```

  这个脚本会遍历 `E:\Adobe\2024` 下的各个软件目录，寻找相应的产品安装配置，复制安装引擎，并根据软件代号自动替换安装器的图标

  最后我们就会得到：

  ```
  Adobe/
  └── 2024/
      ├── PHSP/
      │   ├── Set-up.exe
      │   ├── packages/
      │   ├── products/
      │   └── resources/
      ├── PPRO/
      ├── AME/
      ├── ILST/
      ├── AEFT/
      └── AUDT/
  ```

  每个软件目录都是一个独立的安装包，安装界面也都有各自对应的产品图标

  以后需要安装什么软件，直接把对应的目录拷过去就行了

  建议在正式归档之前先进行一次安装测试，确保安装引擎与所下载的软件版本兼容

  如果想要制作包含多个软件的套件安装包，项目的 `suite_installer` 目录中还提供了 `gen-suite.py`，有兴趣的朋友可以自行研究一下

  ### 关于下载速度

  我实际使用的时候发现了另一个问题，就是这个项目的下载速度有时候也没有想象中的那么快。也就只有百度网盘下载的几十倍而已（200 kb/s）

  于是就去看了一下它的源码

  在 `ccdl-win.py` 的 `download_file()` 函数中，有这么一行：

  ```
  blockSize = 1024  # 1 Kilobyte
  ```

  没错，每次只读取 1 KiB 数据，而且下载文件时使用的是单连接顺序下载

  我们可以先尝试将其改成：

  ```
  blockSize = 256 * 1024  # 256 KiB
  ```

  这样可以减少 Python 层的循环和函数调用开销

  不过，我最后选择了更加简单粗暴的方案：直接把下载交给 IDM 这种下载器

  Python 脚本最有价值的部分其实是解析 Adobe 的产品目录、获取 Manifest、处理依赖关系和生成安装配置。至于文件下载本身，完全可以交给其他程序来做

  如果只是想获取下载链接，可以找到 `download_file()` 函数中的：

  ```
  destDir = os.path.join(dest, filename)
  ```

  在其后添加：

  ```
  print(f"\nURL: {url}", flush=True)
  print(f"Save to: {destDir}", flush=True)
  ```

  这样就可以看到每一个安装资源的原始下载链接，以及它应该保存的位置

  如果使用外部下载器，需要确保文件名和保存目录保持一致，并在文件完整下载后再继续后续的打包操作。部分资源还可能需要保留原脚本的 HTTP 请求头

  我个人使用的是 [FluxDown](https://fluxdown.com/)（顺便安利一下，十分的好用，是我见到为数不多下载速度能逼近 IDM 的开源下载器，作者自研的 Rust 下载引擎，十分强劲），它提供了 aria2 兼容的 JSON-RPC 接口

  我的做法是修改 `download_file()`，让它通过 `aria2.addUri` 将下载任务交给 FluxDown，再通过 `aria2.tellStatus` 等待文件下载完成

  这样 Python 继续负责处理 Adobe 的产品目录和依赖，FluxDown 则负责实际的多线程下载

  实测部分文件的下载速度能够达到 80 MiB/s 以上，这下终于舒服了

  ### 关于 Acrobat

  Acrobat 的情况稍微有点特殊

  虽然上述下载脚本也包含针对 Acrobat 的处理逻辑，但 Adobe 官方本身就提供了 Acrobat 的独立安装包，所以没有必要再费那么大的劲自己去打包

  - [Acrobat Pro 2024 官方下载](https://helpx.adobe.com/acrobat/desktop/get-started/access-the-app/download-acrobat-pro-2024.html)
  - [Acrobat 最新版官方安装包](https://helpx.adobe.com/acrobat/desktop/get-started/access-the-app/install-acrobat.html)

  直接去 Adobe 官网下载即可

  ## 最后

  简单来说，整个安装包的制作过程就是：

  1. 获取 Adobe 产品目录
  2. 选择软件、版本、平台和语言
  3. 解析并下载软件及其依赖
  4. 下载 Adobe 的安装引擎
  5. 将安装引擎和软件资源放在一起
  6. 准备 `Driver.xml`，完成安装包制作

  以前我一直以为这种安装包是某些下载站通过什么复杂的方式从 Creative Cloud 里面提取出来的，没想到实际上我们完全可以直接从 Adobe 的 CDN 获取所需的安装资源

  终于不用再满世界找网盘资源，也不用忍受那些奇奇怪怪的下载站和龟速的百度网盘了

  ## 参考资料

  - [ckamte/adobe-packager-windows](https://github.com/ckamte/adobe-packager-windows)
  - [Adobe 产品下载脚本源码](https://github.com/ckamte/adobe-packager-windows/blob/main/ccdl-win.py)
  - [Adobe 安装引擎构建脚本源码](https://github.com/ckamte/adobe-packager-windows/blob/main/build_installer.py)
  - [早期 Adobe 离线安装包制作教程](https://gist.github.com/muink/c31ef412164bc6961992)
  - [X1a0He/Adobe-Downloader](https://github.com/X1a0He/Adobe-Downloader)
  - [Adobe 官方企业应用部署文档](https://helpx.adobe.com/business/enterprise/deploy-apps-updates/prepare-for-deployment/app-deployment-overview.html)
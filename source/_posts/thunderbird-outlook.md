---
title: 解决 Thunderbird 无法发送 Outlook.com 邮件的问题（SMTP AUTH Disabled / Microsoft Graph）
date: 2026-09-10T12:40:37.911Z
tags:
 - thunderbird
 - outlook
 - microsoft
 - Outlook.com
 - Hotmail
 - Microsoft Graph
 - SMTP
 - OAuth2
updated: 2026-12-07 13:34:51 +08:00
---
由于这个问题是全球用户都会遇到的情况，所以为了英语读者和搜索引擎，我额外提供了这样一份英语的摘要，希望能帮助到你：

> English Summary
If your personal Outlook.com or Hotmail account can receive emails via IMAP but cannot send emails through Thunderbird due to the following SMTP OAuth2 authentication error:
>
> 535 5.7.139 Authentication unsuccessful, SmtpClientAuthentication is disabled for the Mailbox
>
> This guide provides a working workaround using Thunderbird’s native Microsoft Graph backend instead of IMAP/SMTP. By manually configuring the OAuth2 scopes, personal Microsoft accounts can send, receive, and synchronize emails directly through Microsoft Graph.

## 问题

众所周知，Thunderbird 中登录 outlook 邮箱会让你选择 IMAP 或者 POP3，但是这两种方法都是会有同一个结果，尤其是新的 outlook 邮箱，它的 SMTP 默认是封死的，而且根本没法用，会在发送邮件的时候报错 “Thunderbird Login to server smtp-mail.outlook.com with username @outlook.com failed.”

于是在我和 GPT 进行了激烈的讨论之后发现了一些端倪，微软基本上在个人用户的邮箱侧封死了 SMTP 发件的认证端口。转而推它自家的 Exchange 和 Graph API，那么今天我带来的是怎么正确利用 Graph API 在 Thunderbird 登录 outlook 邮箱。

## 解决方案

首先需要保证 Thunderbird 版本在 155 以上（其实 154 就已经支持了）

然后，在 Thunderbird 的登录界面填好名字和邮箱账号之后点击 Manual Configuration 手动配置，**千万不要直接点击 Continue**

![Thunderbird Login 1](thunderbird-outlook/Thunderbird_login1.webp)
接下来选择 Microsoft，不要选 IMAP 和 POP3，然后点击下一步

![Pick Email Account Type](thunderbird-outlook/pick_email_account_type.webp)

service URL 按按照如下填写，然后 Finish Settings：

```text
https://graph.microsoft.com/
```

![clipboard-20260910-205051](thunderbird-outlook/exchange_settings.webp)

然后选择 Microsoft Graph，认证方式保持 OAuth 默认，不要点击 Connect 连接，直接点击 Advanced Configuration

![clipboard-20260910-205554](thunderbird-outlook/pick_email_account_type_2.webp)

接着进入 Account Settings 账号设置 → Server Settings 服务器设置 → Advanced 高级，按照如下填写:

Application ID:
```text
9e5f94bc-e8a4-4e73-b8be-63364c29d753
```

这个是 Thunderbird 在微软那里注册的 Application ID

Tenant ID: 

```text
common
```

Endpoint Host: 

```text
login.microsoftonline.com
```

输入框报错不用管，不要加 `https://`

OAuth Scopes: 
```text
https://graph.microsoft.com/User.Read https://graph.microsoft.com/Mail.ReadWrite https://graph.microsoft.com/Mail.Send offline_access
```

Redirect URL 留空默认

![clipboard-20260910-210740.webp](thunderbird-outlook/Advanced-Account-Settings.webp)

最后点击 OK，回到收件箱，点击一下同步，在弹出的浏览器里面登录就好了

![clipboard-20260910-210831.webp](thunderbird-outlook/local_folders.webp)

## 技术分析

从技术层面看，这次问题的本质是 Microsoft 对部分个人邮箱关闭了 SMTP AUTH，而 Thunderbird 155 又尚未为 Personal Microsoft Account 提供完整的 Graph 自动配置。传统 SMTP 路径会直接被服务器返回 `SmtpClientAuthentication is disabled for the Mailbox`，但 Microsoft Graph 本身仍支持个人 MSA 的 `Mail.ReadWrite` 与 `Mail.Send`。

进一步测试发现，Thunderbird 155 内置的 Graph backend 实际上已经可以正常连接个人 Outlook.com，真正的阻塞点在于其默认 Graph OAuth scopes 额外请求了 `MailboxFolder.ReadWrite`。Personal MSA 不授予这一权限，导致账户验证失败。通过手动配置 Graph，并将 scope 调整为 `User.Read + Mail.ReadWrite + Mail.Send + offline_access` 后，收信、同步和发信均可正常工作。

这说明当前状态更准确地说是：Thunderbird 已经具备 Personal Outlook.com 所需的大部分 Graph 能力，只是官方配置和支持范围仍以 Microsoft 365 为主。因此这更像是一个账户类型适配和默认配置问题，而不是底层协议或 API 能力缺失。

## 参考资料

> - [Microsoft Graph permissions reference — Microsoft Learn](https://learn.microsoft.com/en-us/graph/permissions-reference)
> - [Scopes and permissions in the Microsoft identity platform — Microsoft Learn](https://learn.microsoft.com/en-us/entra/identity-platform/scopes-oidc)
> - [Outlook mail API overview — Microsoft Learn](https://learn.microsoft.com/en-us/graph/api/resources/mail-api-overview)
> - [user: sendMail — Microsoft Graph](https://learn.microsoft.com/en-us/graph/api/user-sendmail)
> - [Thunderbird: Microsoft Graph API — MozillaWiki](https://wiki.mozilla.org/Thunderbird:Microsoft_Graph_API)
> - [OAuth2Providers.sys.mjs — Thunderbird Source Code](https://github.com/mozilla/releases-comm-central/blob/master/mailnews/base/src/OAuth2Providers.sys.mjs)
> - [Thunderbird Desktop New Protocol Support: Microsoft Graph API — Thunderbird Blog](https://blog.thunderbird.net/2026/09/thunderbird-desktop-new-protocol-support-microsoft-graph-api/)
> - [Bug 2084886 — Allow personal Outlook.com accounts to use the existing Microsoft Graph backend through an optional setting — Mozilla Bugzilla](https://bugzilla.mozilla.org/show_bug.cgi?id=2084886)



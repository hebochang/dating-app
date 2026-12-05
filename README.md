# 99久久

## 在电脑上联调账号和聊天

先启动 Docker，再在后端的 `dating-platform` 目录启动完整的本地服务。

```bash
cd ~/Desktop/dating-backend/dating-platform
bash deploy/local-stack.sh up
```

在第二个终端启动客户端。首次拉取项目后先运行 `npm install`。

```bash
cd ~/Desktop/dating-app
DATING_DEV_API_URL=http://127.0.0.1:18084 EXPO_PUBLIC_WS_URL=ws://127.0.0.1:9080/v1/ws npm run web
```

打开 Expo 显示的本机网址，点击「去注册」。在「我的」中编辑并保存公开资料，再打开匹配页。只有保存过公开资料的账号才会出现在推荐中。双方都点「喜欢」后，可以在消息页打开会话和收发文字。浏览器刷新会恢复当前标签页的会话。跳过记录和设备上的照片仍保存于本机。

| 测试环境 | 账号接口地址 |
| --- | --- |
| 电脑浏览器 | Expo 将 HTTP 请求转发到 `DATING_DEV_API_URL`。浏览器直连 `EXPO_PUBLIC_WS_URL`，网页来源需加入 WebSocket 网关的允许列表。 |
| iOS 模拟器 / Android Studio 模拟器 | 将 `EXPO_PUBLIC_API_URL` 设为 `http://127.0.0.1:18084` 或 `http://10.0.2.2:18084`。将 `EXPO_PUBLIC_WS_URL` 设为同一宿主机上 9080 端口的 `/v1/ws` 地址。 |
| 手机真机 | 将 `EXPO_PUBLIC_API_URL` 和 `EXPO_PUBLIC_WS_URL` 设为手机能访问的 HTTPS 接口和 WSS 聊天地址。 |

发布原生客户端时，请在构建环境设置 `EXPO_PUBLIC_API_URL` 为 HTTPS 接口地址。Web 静态部署时，可由站点服务器将 `/v1/` 的客户端 API 请求转发给后端。若 Web 直接访问单独的 API 域名，需为站点来源及 `Authorization`、`Content-Type`、`Idempotency-Key` 请求头配置跨域访问。

生产环境默认使用与 API 相同的域名，请将 `/v1/ws` 的 WebSocket 升级请求转发给聊天网关，或通过 `EXPO_PUBLIC_WS_URL` 指定包含 `/v1/ws` 的完整 WSS 地址。

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **src/app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **example** directory and create a blank **src/app** directory where you can start developing.

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.

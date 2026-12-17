import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vitepress';
import { withMermaid } from 'vitepress-plugin-mermaid';

const isProd = process.env.NODE_ENV === 'production';
const sdklessDemoUrl = isProd
  ? 'https://sweetsea-butimnotsweet.github.io/sremote/demo/sdkless-sandbox/index.html'
  : 'http://127.0.0.1:5500/demo/sdkless-sandbox/index.html';

const rootDistDir = path.resolve(import.meta.dirname, '../../dist');

function serveRootDistPlugin() {
  return {
    name: 'sremote-serve-root-dist',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const cleanUrl = (req.url || '').split('?')[0];
        const match = cleanUrl.match(/^(?:\/sremote)?\/dist\/(sremote(?:\.min)?\.user\.js)$/);
        if (!match) return next();
        const filePath = path.join(rootDistDir, match[1]);
        if (!fs.existsSync(filePath)) return next();
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Access-Control-Allow-Origin', '*');
        fs.createReadStream(filePath).pipe(res);
      });
    },
  };
}

function buildGuideSidebar(prefix, isVi) {
  return [
    {
      text: isVi ? 'Bắt đầu' : 'Getting Started',
      items: [
        {
          text: isVi ? 'Bắt đầu nhanh 5 phút' : '5-Minute Quickstart',
          link: `${prefix}/guides/quickstart/5-minute-quickstart`,
        },
      ],
    },
    {
      text: isVi ? 'Khái niệm & Kiến trúc' : 'Concepts & Architecture',
      items: [
        {
          text: isVi ? 'Kiến trúc tổng quan' : 'Architecture Overview',
          link: `${prefix}/guides/concepts/architecture-overview`,
        },
        {
          text: isVi ? 'Adapter & Vòng đời sự kiện' : 'Adapter & Lifecycle',
          link: `${prefix}/guides/concepts/adapter-and-lifecycle`,
        },
        {
          text: isVi ? 'Kiến trúc FSM' : 'FSM Architecture',
          link: `${prefix}/guides/fsm-architecture`,
        },
        {
          text: isVi ? 'Kiến trúc Protocol Envelope' : 'Protocol Envelope Architecture',
          link: `${prefix}/guides/protocol-envelope-architecture`,
        },
      ],
    },
    {
      text: isVi ? 'Tình huống sử dụng' : 'Use Cases',
      items: [
        {
          text: isVi ? '01. 22 nền tảng với Ready2Use' : '01. Popular Players (Ready2Use)',
          link: `${prefix}/guides/use-cases/01-popular-players-ready2use`,
        },
        {
          text: isVi ? '02. Tự viết Custom Adapter' : '02. Custom Player Adapter',
          link: `${prefix}/guides/use-cases/02-custom-player-adapter`,
        },
        {
          text: isVi ? '03. Media trực tiếp Same-Origin' : '03. Same-Origin Direct Media',
          link: `${prefix}/guides/use-cases/03-same-origin-direct-media`,
        },
        {
          text: isVi ? '04. Cross-Origin với Userscript' : '04. Cross-Origin Userscript',
          link: `${prefix}/guides/use-cases/04-cross-origin-userscript`,
        },
      ],
    },
    {
      text: isVi ? 'Nâng cao' : 'Advanced',
      items: [
        {
          text: isVi ? 'Ma trận tương thích 22 dịch vụ' : 'Compatibility Matrix',
          link: `${prefix}/guides/advanced/compatibility-matrix`,
        },
        {
          text: isVi ? 'Quản lý đa Instance' : 'Multi-Instance Management',
          link: `${prefix}/guides/advanced/multi-instance-management`,
        },
        {
          text: isVi ? 'Chẩn đoán & Xử lý sự cố' : 'Troubleshooting & Debugging',
          link: `${prefix}/guides/advanced/troubleshooting-and-debugging`,
        },
      ],
    },
  ];
}

function buildApiSidebar(prefix, isVi) {
  return [
    {
      text: isVi ? 'Tổng quan' : 'Overview',
      items: [
        { text: isVi ? 'Danh sách API' : 'API Index', link: `${prefix}/api/` },
        { text: 'Ready2Use API', link: `${prefix}/api/ready2use` },
      ],
    },
    {
      text: isVi ? 'Vòng đời & Sự kiện' : 'Lifecycle & Events',
      collapsed: false,
      items: [
        { text: 'hello', link: `${prefix}/api/lifecycle/hello` },
        { text: 'on', link: `${prefix}/api/lifecycle/on` },
        { text: 'off', link: `${prefix}/api/lifecycle/off` },
        { text: 'lock', link: `${prefix}/api/lifecycle/lock` },
        { text: 'bindMetadata', link: `${prefix}/api/lifecycle/bindMetadata` },
      ],
    },
    {
      text: isVi ? 'Điều khiển phát (Playback)' : 'Playback Controls',
      collapsed: false,
      items: [
        { text: 'play', link: `${prefix}/api/playback/play` },
        { text: 'pause', link: `${prefix}/api/playback/pause` },
        { text: 'toggle', link: `${prefix}/api/playback/toggle` },
        { text: 'stop', link: `${prefix}/api/playback/stop` },
        { text: 'seek', link: `${prefix}/api/playback/seek` },
        { text: 'seekTo', link: `${prefix}/api/playback/seekTo` },
        { text: 'seekToLive', link: `${prefix}/api/playback/seekToLive` },
        { text: 'isLive', link: `${prefix}/api/playback/isLive` },
        { text: 'volume', link: `${prefix}/api/playback/volume` },
        { text: 'mute', link: `${prefix}/api/playback/mute` },
        { text: 'speed', link: `${prefix}/api/playback/speed` },
        { text: 'load', link: `${prefix}/api/playback/load` },
        { text: 'swap', link: `${prefix}/api/playback/swap` },
        { text: 'quality', link: `${prefix}/api/playback/quality` },
        { text: 'getQualities', link: `${prefix}/api/playback/getQualities` },
        { text: 'subtitle', link: `${prefix}/api/playback/subtitle` },
        { text: 'getSubtitles', link: `${prefix}/api/playback/getSubtitles` },
        { text: 'shuffle', link: `${prefix}/api/playback/shuffle` },
        { text: 'repeat', link: `${prefix}/api/playback/repeat` },
        { text: 'next', link: `${prefix}/api/playback/next` },
        { text: 'previous', link: `${prefix}/api/playback/previous` },
        { text: 'pip', link: `${prefix}/api/playback/pip` },
        { text: 'fullscreen', link: `${prefix}/api/playback/fullscreen` },
        { text: 'requestFullscreen', link: `${prefix}/api/playback/requestFullscreen` },
        { text: 'exitFullscreen', link: `${prefix}/api/playback/exitFullscreen` },
        { text: 'isFullscreen', link: `${prefix}/api/playback/isFullscreen` },
        { text: 'bufferedRanges', link: `${prefix}/api/playback/bufferedRanges` },
        { text: 'seekableRanges', link: `${prefix}/api/playback/seekableRanges` },
        { text: 'status', link: `${prefix}/api/playback/status` },
        { text: 'capabilities', link: `${prefix}/api/playback/capabilities` },
      ],
    },
    {
      text: isVi ? 'Quản lý Instance' : 'Instances',
      collapsed: true,
      items: [
        { text: 'tag / untag / getByTag', link: `${prefix}/api/instances/tag` },
        { text: 'list', link: `${prefix}/api/instances/list` },
        { text: 'query', link: `${prefix}/api/instances/query` },
        { text: 'note', link: `${prefix}/api/instances/note` },
      ],
    },
    {
      text: isVi ? 'Adapters' : 'Adapters',
      collapsed: true,
      items: [
        { text: 'register', link: `${prefix}/api/adapters/register` },
        { text: 'unregister', link: `${prefix}/api/adapters/unregister` },
        { text: 'get', link: `${prefix}/api/adapters/get` },
      ],
    },
    {
      text: 'RPC',
      collapsed: true,
      items: [
        { text: 'postMessage', link: `${prefix}/api/rpc/postMessage` },
        { text: 'onMessage', link: `${prefix}/api/rpc/onMessage` },
      ],
    },
  ];
}

function buildPackagesSidebar(prefix, isVi) {
  return [
    {
      text: isVi ? 'Các gói Monorepo' : 'Monorepo Packages',
      items: [
        { text: '@sremote/sdk', link: `${prefix}/packages/sdk` },
        { text: '@sremote/ready2use', link: `${prefix}/packages/ready2use` },
        { text: 'SRemote Userscript', link: `${prefix}/packages/userscript` },
        { text: '@sremote/shared', link: `${prefix}/packages/shared` },
        { text: isVi ? 'Lịch sử thay đổi (Changelog)' : 'Changelog', link: `${prefix}/packages/changelog` },
      ],
    },
  ];
}

export default withMermaid(
  defineConfig({
    base: '/sremote/',
    title: 'SRemote',
    description: 'Unified Media Remote for Embedded Iframes',
    ignoreDeadLinks: false,
    head: [
      ['link', { rel: 'icon', type: 'image/svg+xml', href: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">🎛️</text></svg>' }],
    ],
    vite: {
      plugins: [serveRootDistPlugin()],
      optimizeDeps: {
        include: ['fastdom', 'mermaid'],
      },
    },
    themeConfig: {
      search: {
        provider: 'local',
      },
      socialLinks: [
        { icon: 'github', link: 'https://github.com/SweetSea-ButImNotSweet/sremote' },
      ],
    },
    locales: {
      root: {
        label: 'English',
        lang: 'en',
        themeConfig: {
          nav: [
            { text: 'Guides', link: '/guides/quickstart/5-minute-quickstart' },
            { text: 'API', link: '/api/' },
            { text: 'Playground', link: '/playground' },
            { text: 'SDK-less Demo', link: sdklessDemoUrl },
            { text: 'Packages', link: '/packages/sdk' },
          ],
          sidebar: {
            '/guides/': buildGuideSidebar('', false),
            '/api/': buildApiSidebar('', false),
            '/packages/': buildPackagesSidebar('', false),
          },
        },
      },
      vi: {
        label: 'Tiếng Việt',
        lang: 'vi',
        link: '/vi/',
        themeConfig: {
          nav: [
            { text: 'Hướng dẫn', link: '/vi/guides/quickstart/5-minute-quickstart' },
            { text: 'API', link: '/vi/api/' },
            { text: 'Playground', link: '/vi/playground' },
            { text: 'SDK-less Demo', link: sdklessDemoUrl },
            { text: 'Packages', link: '/vi/packages/sdk' },
          ],
          sidebar: {
            '/vi/guides/': buildGuideSidebar('/vi', true),
            '/vi/api/': buildApiSidebar('/vi', true),
            '/vi/packages/': buildPackagesSidebar('/vi', true),
          },
        },
      },
    },
  })
);

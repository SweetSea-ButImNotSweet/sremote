import { sremote } from '@sremote/sdk';

// [cmt_odysee_no_adapter]
document.addEventListener('DOMContentLoaded', async () => {
  await sremote.ready();
  sremote.hello();

  sremote.on('accept', data => {
    console.log('✅ Connected to Odysee media via SRemote:', data.target || data.element);
  });
});

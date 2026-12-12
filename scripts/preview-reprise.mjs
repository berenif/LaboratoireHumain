// Windows launcher for the already built app. Serve web/dist on loopback only.
import {spawn} from 'node:child_process';
const server=spawn(process.execPath,['scripts/serve-rust-preview.mjs','web/dist','5185'],
  {stdio:['inherit','pipe','inherit']});
server.stdout.once('data',data=>{
  process.stdout.write(data);
  if(process.platform==='win32'&&!process.argv.includes('--no-open')){
    const browser=spawn('explorer.exe',['http://127.0.0.1:5185/'],{stdio:'ignore',windowsHide:true});
    browser.on('error',()=>console.log('Ouvrez http://127.0.0.1:5185/ dans votre navigateur.'));
    browser.unref();
  }
});
process.once('SIGINT',()=>server.kill());
server.on('exit',code=>{process.exitCode=code??0});

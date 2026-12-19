// 打包后给 寿灯.exe 换上自己的图标和名称（纯 JS 改 PE 资源，不需要 Wine）
const fs = require('fs'), path = require('path'), ResEdit = require('resedit');
module.exports = async (ctx) => {
  if (ctx.electronPlatformName !== 'win32') return;
  const exePath = path.join(ctx.appOutDir, `${ctx.packager.appInfo.productFilename}.exe`);
  const exe = ResEdit.NtExecutable.from(fs.readFileSync(exePath), { ignoreCert: true });
  const res = ResEdit.NtExecutableResource.from(exe);
  const ico = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(__dirname, 'icon.ico')));
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  const g = groups[0];
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, g ? g.id : 1, g ? g.lang : 1033, ico.icons.map(i => i.data));
  const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];
  if (vi) {
    const langs = vi.getAllLanguagesForStringValues();
    for (const l of langs) vi.setStringValues(l, { ProductName: '寿灯', FileDescription: '寿灯 · 祠堂十日', CompanyName: '寿灯', LegalCopyright: '' });
    vi.outputToResourceEntries(res.entries);
  }
  res.outputResource(exe);
  fs.writeFileSync(exePath, Buffer.from(exe.generate()));
  console.log('  • 图标已换上', exePath, '图标组', g && g.id);
};

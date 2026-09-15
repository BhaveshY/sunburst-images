import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

try {
  if (Number(process.versions.node.split('.')[0]) < 22) throw new Error('Install Node.js 22 or newer first.');
  const source = path.dirname(fileURLToPath(import.meta.url));
  const target = path.join(process.env.CODEX_HOME || path.join(os.homedir(),'.codex'),'skills','sunburst-images');
  const project = process.argv[2];
  if (project && !/^proj_[A-Za-z0-9]+$/.test(project)) throw new Error('Optional argument must be your assigned proj_ ID.');
  const home = path.resolve(process.env.CODEX_IMAGES_HOME || path.join(os.homedir(),'Documents','Codex Images'));
  const files = ['SKILL.md','README.md','install.mjs','scripts/images.mjs','scripts/images.test.mjs'];
  if (source !== target) {
    for (const relative of files) {
      try { await fs.access(path.join(target,relative)); throw new Error('Skill already installed; review existing files before updating: '+target); }
      catch(e) { if(e.code !== 'ENOENT') throw e; }
    }
    await fs.mkdir(path.join(target,'scripts'),{recursive:true});
    for (const relative of files) await fs.copyFile(path.join(source,relative),path.join(target,relative));
  }
  await fs.mkdir(home,{recursive:true});
  if (project) {
    const profilePath = path.join(home,'profile.json');
    try { await fs.writeFile(profilePath,JSON.stringify({project},null,2),{flag:'wx'}); }
    catch(e) {
      if(e.code !== 'EEXIST') throw e;
      const old=JSON.parse(await fs.readFile(profilePath,'utf8'));
      if(old.project !== project) throw new Error('Existing profile belongs to a different project; left unchanged.');
    }
  }
  console.log(JSON.stringify({installedSkill:target,dataFolder:home,project:project || 'Configure your assigned project before use',secretCreated:false},null,2));
} catch(e) { console.error(e.message);process.exitCode=1; }

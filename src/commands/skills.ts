import * as fs from 'fs';
import * as path from 'path';

export async function handleSkills(args: string[]): Promise<void> {
  const subcommand = args[0];
  const workspace = process.cwd();

  if (subcommand === 'list' || !subcommand) {
    const skillsDir = path.join(workspace, '.http-forge', 'skills');
    if (!fs.existsSync(skillsDir)) {
      console.log('No skills directory found. Create .http-forge/skills/ and add .md files.');
      return;
    }
    const skills: Array<{ name: string; description: string; path: string }> = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.md')) {
          const content = fs.readFileSync(full, 'utf-8');
          const nameMatch = content.match(/^name:\s*(.+)$/m);
          const descMatch = content.match(/^description:\s*(.+)$/m);
          skills.push({
            name: nameMatch ? nameMatch[1].trim() : entry.name.replace('.md', ''),
            description: descMatch ? descMatch[1].trim() : '',
            path: path.relative(skillsDir, full),
          });
        }
      }
    };
    walk(skillsDir);
    if (skills.length === 0) {
      console.log('No skills found.');
      return;
    }
    console.log(`Found ${skills.length} skill(s):`);
    for (const s of skills) {
      console.log(`  ${s.name} — ${s.description} (${s.path})`);
    }
  } else if (subcommand === 'run') {
    const skillName = args[1];
    if (!skillName) {
      console.error('Error: skill name required. Usage: http-forge skills run <name>');
      process.exit(2);
    }
    const skillsDir = path.join(workspace, '.http-forge', 'skills');
    const findSkill = (dir: string): string | null => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          const found = findSkill(full);
          if (found) return found;
        } else if (entry.name.endsWith('.md')) {
          const content = fs.readFileSync(full, 'utf-8');
          const nameMatch = content.match(/^name:\s*(.+)$/m);
          const name = nameMatch ? nameMatch[1].trim() : entry.name.replace('.md', '');
          if (name === skillName) return full;
        }
      }
      return null;
    };
    if (!fs.existsSync(skillsDir)) {
      console.error('No skills directory found.');
      process.exit(2);
    }
    const filePath = findSkill(skillsDir);
    if (!filePath) {
      console.error(`Skill "${skillName}" not found.`);
      process.exit(2);
    }
    console.log(fs.readFileSync(filePath, 'utf-8'));
  } else if (subcommand === '--help' || subcommand === '-h') {
    console.log(`
Usage: http-forge skills [list|run] [options]

List and run AI agent skills from .http-forge/skills/

Subcommands:
  list              List all available skills (default)
  run <name>        Print a skill's content

Examples:
  http-forge skills list
  http-forge skills run generate-tests
`);
  } else {
    console.error(`Unknown subcommand: ${subcommand}`);
    process.exit(2);
  }
}

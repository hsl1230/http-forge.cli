import * as fs from 'fs';
import {
  listWorkspaceSkills,
  readWorkspaceSkill,
  workspaceSkillsDir,
} from '@http-forge/core';

export async function handleSkills(args: string[]): Promise<void> {
  let workspace = process.env.HTTP_FORGE_WORKSPACE ?? process.cwd();
  const positional: string[] = [];

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--workspace' && i + 1 < args.length) {
      workspace = args[++i];
    } else if (args[i] === '--help' || args[i] === '-h') {
      printUsage();
      return;
    } else {
      positional.push(args[i]);
    }
  }

  const subcommand = positional[0] ?? 'list';

  if (subcommand === 'list') {
    const skills = listWorkspaceSkills(workspace);
    if (skills.length === 0) {
      const dir = workspaceSkillsDir(workspace);
      console.log(
        fs.existsSync(dir)
          ? 'No skills found.'
          : 'No skills directory found. Create .http-forge/skills/ and add .md files.'
      );
      return;
    }
    console.log(`Found ${skills.length} skill(s):`);
    for (const skill of skills) {
      console.log(`  ${skill.name} — ${skill.description} (${skill.path})`);
    }
  } else if (subcommand === 'run') {
    const skillName = positional[1];
    if (!skillName) {
      console.error('Error: skill name required. Usage: http-forge skills run <name>');
      process.exit(2);
    }
    const skill = readWorkspaceSkill(workspace, skillName);
    if (!skill) {
      console.error(`Skill "${skillName}" not found.`);
      process.exit(2);
    }
    process.stdout.write(skill.content.endsWith('\n') ? skill.content : `${skill.content}\n`);
  } else {
    console.error(`Unknown subcommand: ${subcommand}`);
    printUsage();
    process.exit(2);
  }
}

function printUsage(): void {
  console.log(`
Usage: http-forge skills [list|run <name>] [options]

List and run AI agent skills from .http-forge/skills/

Subcommands:
  list              (deprecated alias) use "list skills"
  run <name>        Print a skill's content (by name or relative path)

Options:
  --workspace <path>  Workspace folder (default: $HTTP_FORGE_WORKSPACE or cwd)
  -h, --help          Show this help

Examples:
  http-forge list skills
  http-forge skills run generate-tests
`);
}

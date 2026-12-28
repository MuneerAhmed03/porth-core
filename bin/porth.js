#!/usr/bin/env node
const [command, ...args] = process.argv.slice(2)
if (command === 'skill' || (command === 'help' && args[0] === 'skill')) {
  const { runSkill } = await import('./skill.js')
  try {
    runSkill(command === 'help' ? [] : args)
  } catch (error) {
    console.error('porth skill:', error.message)
    process.exitCode = 1
  }
} else {
  await import('porth-cli')
}

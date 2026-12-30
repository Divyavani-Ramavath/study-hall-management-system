// Helpers for the scripts that ask questions in the terminal.
import readline from 'node:readline';

export function stop(message) {
  console.error(`\n${message}`);
  process.exit(1);
}

// Asks one question. With hidden = true, the typed characters are not shown.
export function ask(question, hidden = false) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.on('SIGINT', () => stop('Cancelled.')); // Ctrl+C

    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write('\n');
      resolve(answer);
    });

    // The question is already on screen; from now on, print nothing
    if (hidden) rl._writeToOutput = () => {};
  });
}

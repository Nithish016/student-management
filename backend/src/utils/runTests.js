import { execSync } from 'node:child_process';

const suites = [
  'src/utils/testAuth.js',
  'src/utils/testPeople.js',
  'src/utils/testAcademics.js',
  'src/utils/testApi.js',
];

for (const suite of suites) {
  console.log(`\n=== Running ${suite} ===`);
  execSync(`node ${suite}`, { stdio: 'inherit' });
}

console.log('\nALL EDUMANAGE END-TO-END SUITES PASSED!');

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

function replaceInFile(filePath) {
  try {
    let content = fs.readFileSync(filePath, 'utf8');
    let newContent = content
      .replace(/hcmut\.edu\.vn/g, 'eiu.edu.vn')
      .replace(/HCMUT/g, 'EIU');
      
    if (content !== newContent) {
      fs.writeFileSync(filePath, newContent, 'utf8');
      console.log(`Updated: ${filePath}`);
    }
  } catch (err) {
    console.error(`Error reading/writing ${filePath}:`, err);
  }
}

// Get the files from git
const files = execSync('git ls-files').toString().split('\n').filter(f => f.trim() !== '');

for (const file of files) {
  const fullPath = path.join(__dirname, file);
  if (fs.existsSync(fullPath)) {
    replaceInFile(fullPath);
  }
}

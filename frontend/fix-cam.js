const fs = require('fs');
const file = 'src/app/(mobile)/student/checkin/[session_id]/_components/FaceVerifyStep.tsx';
let content = fs.readFileSync(file, 'utf8');

const target = `        imageSrc = canvas.toDataURL('image/jpeg', 0.85);
      }`;
      
const replacement = `        imageSrc = canvas.toDataURL('image/jpeg', 0.85);
      }
      
      // Stop the camera explicitly
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
        streamRef.current = null;
      }`;

content = content.replace(target, replacement);
fs.writeFileSync(file, content, 'utf8');

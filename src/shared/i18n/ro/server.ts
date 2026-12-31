/** Messages from the API: what it refuses, and why. */
export const server = {
  // The headings and values of the CSV files.
  "Plus-one / partner": "Însoțitor / partener",
  "Guest's message": "Mesajul invitatului",
  "Invited (no answer yet)": "Invitat (fără răspuns)",
  child: "copil",
  "Table name": "Numele mesei",
  Guest: "Invitat",
  Parent: "Părinte",
  Partner: "Partener",
  Child: "Copil",
  "Children in family": "Copii în familie",
  "Enter a valid email address": "Scrie o adresă de email validă",
  "Email must be at most 254 characters": "Emailul poate avea cel mult 254 de caractere",
  "There is already an account with this email. Sign in to that one instead.":
    "Există deja un cont cu acest email. Conectează-te la acela.",
  "Another account already has this email": "Alt cont are deja acest email",
  "Another Gather account already has this Google account's email":
    "Alt cont Gather are deja emailul acestui cont Google",
  "The email is that of the linked Google account": "Emailul este cel al contului Google legat",
  "Confirm with Google that it's you, then choose a password": "Confirmă cu Google că ești tu, apoi alege o parolă",
  "Signing in with Google isn't set up on this server": "Conectarea cu Google nu este activată pe acest server",
  "This Google account is already linked to another Gather account":
    "Acest cont Google este legat deja de alt cont Gather",
  "Your account already has another Google account linked. Unlink that one in Settings first.":
    "Contul tău are deja legat alt cont Google. Dezleagă-l mai întâi pe acela din Setări.",
  "Choose a password first, so you can still sign in": "Alege mai întâi o parolă, ca să te poți conecta în continuare",
  "Your account has reached its limit of weddings ({limit})": "Contul tău a ajuns la limita de nunți ({limit})",
  "This wedding's storage for receipts is full. Permanently delete files you no longer need, or ask for more space at {email}.":
    "Spațiul nunții pentru chitanțe este plin. Șterge definitiv fișierele de care nu mai ai nevoie sau cere mai mult spațiu la {email}.",
  "This account isn't part of any wedding": "Acest cont nu face parte din nicio nuntă",
  "Username must be 3-64 characters: letters, digits, dot, dash or underscore":
    "Numele de utilizator trebuie să aibă 3-64 de caractere: litere, cifre, punct, cratimă sau liniuță jos",
  "This username is taken. Choose another one.": "Acest nume de utilizator este deja folosit. Alege altul.",
  "This temporary password has expired. Ask for a new one.": "Parola temporară a expirat. Cere una nouă.",
  "Deleted guests are erased for good and can't be brought back":
    "Invitații șterși sunt șterși definitiv și nu mai pot fi recuperați",
  "Incorrect username or password": "Numele de utilizator sau parola sunt greșite",
  "The new password must be different from the current one": "Parola nouă trebuie să fie diferită de cea actuală",
  "Password must be at most 256 characters": "Parola poate avea cel mult 256 de caractere",
  "History entry not found": "Modificarea nu a fost găsită",
  "These records were changed again afterwards. Revert the later changes first.":
    "Înregistrările au fost modificate între timp. Revocă întâi modificările mai noi.",
  "{name} was changed again since then. Revert the newer change first.":
    "{name}: între timp a mai fost o modificare. Revoc-o întâi pe aceea.",
  "Table {number} was changed again since then. Revert the newer change first.":
    "Masa {number} a fost modificată între timp. Revocă întâi modificarea mai nouă.",
  "{name} comes with {partner} now. Unlink them first.": "{name} vine acum cu {partner}. Separă-i întâi.",
  "Table {number} is another table now. Change its number first.":
    "Numărul {number} e acum al altei mese. Schimbă întâi numărul ei.",
  "There is already another table for the parents. Delete it first.":
    "Există deja altă masă a părinților. Șterge-o întâi pe aceea.",
  "There is already another wedding table. Delete it first.":
    "Există deja altă masă a mirilor. Șterge-o întâi pe aceea.",
  "Table {number} was deleted since then. Bring it back first.":
    "Masa {number} a fost ștearsă între timp. Adu-o întâi înapoi.",
  'The venue "{name}" was deleted since then. Bring it back first.':
    "Locația „{name}” a fost ștearsă între timp. Adu-o întâi înapoi.",
  "This change has already been reverted": "Modificarea a fost deja revocată",
  "Too many failed attempts. Try again in {minutes} minutes.":
    "Prea multe încercări greșite. Încearcă din nou peste {minutes} {de}minute.",
  "Too many failed attempts. Try again in 1 minute.": "Prea multe încercări greșite. Încearcă din nou peste 1 minut.",
  "The bride and groom can only be paired with each other": "Mirii trebuie să rămână împreună",
  "At most {most} fees per venue": "Prea multe taxe pentru o locație: maximul este {most}",
  "Guest not found": "Invitatul nu a fost găsit",
  "Plus-one guest not found": "Însoțitorul nu a fost găsit",
  "Room item not found": "Elementul din sală nu a fost găsit",
  "Venue not found": "Locația nu a fost găsită",
  "Attire not found": "Ținuta nu a fost găsită",
  "Decoration not found": "Decorul nu a fost găsit",
  "Entertainment not found": "Divertismentul nu a fost găsit",
  "Photo/video service not found": "Serviciul foto/video nu a fost găsit",
  "Expense not found": "Cheltuiala nu a fost găsită",
  "Task not found": "Sarcina nu a fost găsită",
  "Moment not found": "Momentul nu a fost găsit",
  "Invalid email address": "Adresa de email nu este corectă",
  "The number must be at least {least}": "Numărul trebuie să fie cel puțin {least}",
  "The number must be more than {least}": "Numărul trebuie să fie mai mare decât {least}",
  "The number must be at most {most}": "Numărul poate fi cel mult {most}",
  "The text can have at most {most} characters": "Textul poate avea cel mult {most} {de}caractere",
  "A value is not valid": "O valoare nu este corectă",
  "Only one {type} can be added": "Se poate adăuga o singură dată: {type}",
  "Only one {type} table is allowed": "Este permisă o singură masă de tip {type}",
  "A table has {least} to {most} seats": "O masă are între {least} și {most} {de}locuri",
  "Table {number} already exists": "Masa {number} există deja",
  "Table {number} is kept for the wedding party table": "Masa {number} e păstrată pentru masa mirilor",
  "The wedding party table is always table {number}": "Masa mirilor e mereu masa {number}",
  "A table number is from 1 to {most}": "Numărul mesei e între 1 și {most}",
  "The wedding party table needs at least {seats} seats for the couple and godparents":
    "Masa mirilor are nevoie de cel puțin {seats} {de}locuri pentru miri și nași",
  "This was already saved the first time": "S-a salvat deja de prima dată",
  "This change conflicts with an existing record": "Există deja ceva cu aceleași date",
  "A referenced record does not exist": "Ceva la care se face referire nu mai există",
  "Internal server error": "Eroare de server",
  "Request body must be valid JSON": "Cererea nu este validă",
  "That makes {total} children, and a guest and their plus-one can bring at most {most} together. Lower the number of children first.":
    "Numărul de copii ar ajunge la {total}, iar un invitat și însoțitorul lui pot veni împreună cu cel mult {most}. Numărul trebuie micșorat mai întâi.",
  "This account can only view the plan": "Acest cont poate doar să vadă planul, fără să-l modifice",
  "File storage is not connected": "Spațiul pentru fișiere nu este conectat",
  "This file was deleted for good and can't be brought back":
    "Fișierul a fost șters definitiv și nu mai poate fi recuperat",
  "What this file belonged to was deleted. Bring that back first.":
    "Cheltuiala sau plata acestui fișier a fost ștearsă. Adu-o întâi pe aceea înapoi.",
};

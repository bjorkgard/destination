Senast ändrad 27 december 2026.

Game Room är en gratis spelplattform för hobbybruk. Här står vad vi sparar om dig, varför, hur länge och vad du kan göra åt det.

## Vem som är ansvarig

Personuppgiftsansvarig är Nathanael Björkgård, som driver Game Room som privatperson. Skriv till [nathanael.bjorkgard@natcraft.studio](mailto:nathanael.bjorkgard@natcraft.studio) om du har frågor om dina uppgifter.

## Vad vi sparar och varför

**Om du spelar som gäst**

- **En gästnyckel.** Din webbläsare får en slumpad nyckel i kakan `guest` så att den hittar tillbaka till dina spel. Vi sparar bara en hash av nyckeln, på de platser du spelar. Rättslig grund: berättigat intresse (att du ska kunna spela utan konto). Vi tar bort hashen från en plats 90 dagar efter att spelet är slut, eller när du lägger till spelet på ett konto.
- **Namnet du spelar under.** De andra spelarna i spelet ser det. Om du spelar med ett konto ser de även din avatar, oavsett om din profil är offentlig eller inte. Rättslig grund: berättigat intresse (ett spel behöver namn på sina spelare). 90 dagar efter att ett spel är slut byts ditt namn på den platsen ut mot "Former player".

**Om du skapar ett konto**

- **Kontouppgifter:** ditt namn, din e-postadress, ditt lösenord (sparat bara som hash), ditt användarnamn, din avatar, ditt språk och om din profil är offentlig. Om du slår på dem även hemligheten för tvåstegsinloggning, dess återställningskoder och dina passkeys. Ditt namn visas bara för dig. Rättslig grund: avtal (för att ge dig kontot du bad om). Sparas tills du tar bort ditt konto.
- **Dina spel och resultat:** dina platser, poäng och linjer. Rättslig grund: avtal. Sparas tills du tar bort ditt konto. De andra spelarna behåller resultaten från spel ni spelat tillsammans, men din plats visar då "Former player" och är inte längre kopplad till dig.
- **En offentlig profil**, bara om du väljer det. Profiler är privata från början. När profilen är offentlig kan vem som helst se ditt användarnamn, din avatar, din statistik och dina senaste spel. Rättslig grund: ditt eget val; du kan stänga av den när du vill i inställningarna.
- **Delade flygturer.** När du delar flygturen från ett spel ser alla med länken ditt användarnamn, din avatar, din poäng, din rutt, en bild av rutten, datumet och om din profil är offentlig. Rättslig grund: avtal. Sparas tills du tar bort länken eller ditt konto.
- **Användarnamn du lämnat.** När du byter användarnamn eller tar bort ditt konto sparar vi en nycklad hash av det gamla namnet, så att ingen annan kan ta det och utge sig för att vara du. Hashen går inte att göra om till namnet utan en hemlig nyckel på vår server. Så länge ditt konto finns är hashen kopplad till det. Rättslig grund: berättigat intresse (att skydda spelare mot att någon utger sig för att vara dem). Sparas för alltid, eftersom skyddet annars upphör.
- **Länkar för att återställa lösenord.** En begäran sparar en hashad nyckel för din e-postadress. Länken fungerar i 60 minuter. Uppgiften tas bort när du använder den, när du ber om en ny eller när du tar bort ditt konto.

**För alla**

- **Sessioner.** När du besöker sidan sparar servern en session med din IP-adress, din webbläsares user agent och, om du är inloggad, ditt konto. Rättslig grund: berättigat intresse (att hålla dig inloggad och sidan säker). En session upphör efter 120 minuter utan aktivitet och tas då bort; dina sessioner tas också bort när du tar bort ditt konto.
- **Meddelanden i chatten.** Vissa spel har en chatt för spelarna i ett parti. Om du skriver där sparar vi texten och vilken plats i partiet som skrev den. Bara de som har en plats i partiet kan läsa den. Rättslig grund: berättigat intresse (att spelarna i ett spel ska kunna prata med varandra). Dina meddelanden tas bort 24 timmar efter att partiet är slut, eller direkt när du tar bort ditt konto. Ett parti som aldrig tar slut tas bort efter 7 dagar utan drag, och dess meddelanden med det.
- **Begränsningar mot missbruk.** För att stoppa missbruk räknar vi förfrågningar per IP-adress, per gästnyckel eller konto och, vid inloggning, per e-postadress och IP-adress. Rättslig grund: berättigat intresse (säkerhet). Räkningarna försvinner efter högst en timme.
- **Loggar.** Serverns loggar, även webbserverns, kan innehålla tekniska uppgifter som IP-adresser, så att vi kan driva sidan och rätta fel. Rättslig grund: berättigat intresse (att driva sidan). Loggarna sparas i 14 dagar.
- **Spel i realtid.** Spelets uppdateringar når din webbläsare över en direktanslutning till vår egen server. Servern ser din IP-adress medan du är ansluten.

## Spårvagnar och båtar i realtid

Stadsvyn visar spårvagnar och båtar där de är just nu. Positionerna kommer från regional kollektivtrafiks öppna data (CC0). Vår server hämtar dem; din webbläsare kontaktar ingen annan, och datan innehåller inget om besökare.

## Kakor och lagring i webbläsaren

Vi använder inga kakor för reklam eller statistik och inga kakor från tredje part.

| Kaka                | Vad den gör                                              | Hur länge                                                                    |
| ------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `game-room-session` | Håller din session                                       | 120 minuter                                                                  |
| `XSRF-TOKEN`        | Skyddar formulär mot förfalskning                        | 120 minuter                                                                  |
| `guest`             | Din gästnyckel                                           | 90 dagar från att du senast tryckte på Spela som gäst eller besökte ett spel |
| `remember_web_…`    | Håller dig inloggad, bara om du kryssar i "Kom ihåg mig" | 400 dagar                                                                    |
| `locale`            | Språket du väljer                                        | 5 år                                                                         |
| `appearance`        | Utseendet du väljer                                      | 1 år                                                                         |

Din webbläsare sparar också några saker i sin egen lagring. Inget av det är personuppgifter, och det lämnar aldrig din enhet:

- ditt val av utseende, om du gör ett;
- om dess 3D-vy fungerade;
- `guide-offered` (lokal lagring): att guiden har erbjudits, så att den inte erbjuds igen;
- `chat` (lokal lagring): vilka spelare du har dolt i chatten i ett parti, och hur långt du har läst;
- `sound` (lokal lagring): om ljudet är på, och volymen, om du väljer något av dem;
- `flight-seen` (sessionslagring): att flygturen från ett spel har visats; det försvinner när du stänger fliken.

## Vilka fler som hanterar dina uppgifter

- **Drift.** Sidan körs på en server från DigitalOcean, LLC (USA), i dess datacenter i Frankfurt i Tyskland, och sköts med Laravel Forge (Laravel Holdings Inc., USA).
- **E-post.** E-post om ditt konto, som bekräftelse av e-postadress och länkar för att återställa lösenord, skickas genom Postmark (ActiveCampaign, tidigare Wildbit, USA). Postmark får din e-postadress och innehållet i brevet.

Vi säljer inte dina uppgifter, visar ingen reklam och använder ingen webbanalys.

## Överföring utanför EU

DigitalOcean, Laravel Forge och Postmark är amerikanska företag, så uppgifter kan föras över till USA. Sådana överföringar kan ske enligt EU–US Data Privacy Framework eller standardavtalsklausuler.

## Måste du lämna uppgifter?

Nej. Du kan spela som gäst; det kräver bara gästkakan. För att skapa ett konto måste du ange ett namn, en e-postadress, ett användarnamn, en avatar och ett lösenord; utan dem kan vi inte ge dig ett konto.

## Dina rättigheter

Du får be att se uppgifterna vi har om dig, att få dem rättade eller borttagna, att få användningen begränsad och att få dina kontouppgifter i ett format du kan ta med dig. Du får invända mot all användning som bygger på berättigat intresse. Du kan själv ändra dina uppgifter och ta bort ditt konto i inställningarna. Skriv till adressen ovan om allt annat; vi svarar inom en månad.

Du får klaga hos Integritetsskyddsmyndigheten (IMY, [imy.se](https://www.imy.se)).

## Barn

Spelare under 13 år behöver tillåtelse av en vårdnadshavare för att skapa ett konto. Profiler är privata om inte spelaren själv gör dem offentliga.

## Ändringar

När den här informationen ändras uppdaterar vi datumet överst.

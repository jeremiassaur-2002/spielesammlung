# Meme-Runde

Partyspiel für 3 bis 15 Leute, jeder am eigenen Handy: Ein Bild hängt an der Wand, alle legen einen Spruch dazu, der
Richter liest vor und wählt den besten. Wer die Runde gewinnt, bekommt das Bild und ist als Nächstes Richter.

## Ablauf
1. Der Richter sucht ein Bild aus: eines von vier Vorschlägen oder ein eigenes vom Handy.
2. Alle anderen legen eine ihrer 7 Karten oder tippen mit einem Joker selbst.
3. Der Richter deckt die Sprüche einzeln auf und liest sie vor. Von wem sie sind, steht erst nach der Entscheidung da.
4. Der Richter gibt einem Spruch das Bild. Weiter geht es, wenn der Spielleiter drückt.

Im Warteraum einstellbar: wer den Sieger kürt (Sieger wird Richter, reihum oder Abstimmung), Sprüche harmlos und derb auf
Deutsch und Englisch, wie viel selbst getippt wird, Bildquellen, Ziel, Zeit und Handtausch.

## Bilder
- **Eigene Memes** werden auf dem Handy neu gezeichnet, dabei fallen Aufnahmeort und andere Angaben weg. Sie liegen nur
  auf diesem Handy. Verschickt werden sie verschlüsselt, und nur wenn sie vorgeschlagen oder gezeigt werden. Das
  Vorschlagen ist anfangs aus. Man schaltet es unter „Meine Memes“ ein, und es gilt nur für diesen Raum.
- **Freie Bilder** liegen in `bilder/`, Herkunft und Lizenz in `bilder/quellen.md`. Bekannte Meme-Vorlagen gehören nicht
  hierher, weil sie geschützt sind.
- **Imgflip-Vorlagen** lädt jedes Handy selbst, wenn die Quelle eingeschaltet ist. Der Link zu imgflip.com ist Pflicht.

## Aufbau
| Datei | Aufgabe |
| --- | --- |
| `engine.js` | Regeln als reine Funktionen, `sicht()` für alle, `hand()` für einen |
| `host.js`, `client.js` | Das Handy des Spielleiters führt den Stand, die anderen schicken Wünsche. Fällt es aus, übernimmt das nächste. Wer nur selbst kein Netz hat, wartet, statt eine eigene Partie weiterzuführen. |
| `pruefung.js` | setzt fremde Stände und Hände aus geprüften Feldern neu zusammen |
| `bilder.js` | Hochladen, Verkleinern, Verteilen in Stücken mit Prüfsumme |
| `view.js`, `flicken.js`, `main.js` | Oberfläche, sparsames Neuzeichnen, Einbau in die App |
| `probe.js` | simulierte Mitspieler, nur in der Testfassung ohne Netz |

## Was der Schutz leistet
Die Karten der anderen kennt nur das Handy des Spielleiters. An alle geht nur, was alle sehen dürfen, die eigene Hand geht
verschlüsselt an ein Gerät. Getippte Sprüche und Namen werden immer als Text angezeigt. Wer sich mit veränderter App als
Führender ausgibt, dem folgt niemand: Es zählt, was der Spielleiter des Raums sagt, und er richtet sich nach der Mehrheit.
Tun sich mehrere zusammen, können sie die Partie weiterhin stören, aber keine fremden Karten sehen.

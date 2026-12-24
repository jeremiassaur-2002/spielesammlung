// Wörterliste für den Computer. Welches Wort gerade gesucht wird, steht nur im Stand des Spielleiters.
// Neue Wörter einfach dazuschreiben: 3 bis 20 Buchstaben, nur Buchstaben von A bis Z, Ä, Ö, Ü, ß und Bindestrich.
export const LISTE = {
  'ein Tier': `Schmetterling Eichhörnchen Elefant Giraffe Krokodil Pinguin Känguru Nashorn Schildkröte Papagei Delfin Igel Maulwurf Waschbär
    Leopard Fledermaus Chamäleon Hamster Kaninchen Marienkäfer Regenwurm Seepferdchen Tintenfisch Zebra Ameise Biber Dachs Eule Flamingo Gorilla
    Hyäne Jaguar Kamel Libelle Meerschweinchen Nilpferd Otter Pfau Qualle Rentier Schnecke Tiger Uhu Wildschwein Ziege Luchs Lama Specht Storch
    Frosch Hummel Wespe Eisbär Faultier Murmeltier Stachelschwein Hai Krebs Wal Panda Lurch Molch Yak Gecko Iltis`,
  'etwas zu essen': `Spaghetti Pfannkuchen Kartoffelsalat Schokolade Erdbeere Himbeere Banane Ananas Wassermelone Käsekuchen Lasagne Brokkoli
    Gurke Tomate Paprika Zwiebel Knoblauch Butterbrot Brezel Croissant Marmelade Honig Joghurt Müsli Pudding Apfelstrudel Currywurst Schnitzel
    Bratkartoffeln Spiegelei Rührei Pommes Hamburger Pizza Suppe Salami Quark Nudelauflauf Zimtschnecke Lebkuchen Plätzchen Vanilleeis Kürbis
    Rosenkohl Spargel Radieschen Mandarine Pfirsich Aprikose Kokosnuss Walnuss Haselnuss Maultaschen Knödel Sauerkraut Zucchini Keks Oliven Lauch`,
  'etwas zu trinken': 'Kaffee Kakao Apfelsaft Mineralwasser Limonade Pfefferminztee Milch Smoothie Buttermilch Orangensaft Eistee Sirup Kräutertee',
  'etwas im Haus': `Waschmaschine Kühlschrank Staubsauger Badewanne Teppich Fernseher Lampe Bücherregal Kopfkissen Bettdecke Spiegel Schublade
    Türklinke Treppe Steckdose Vorhang Besen Eimer Schrank Sofa Sessel Stuhl Wecker Zahnbürste Handtuch Seife Föhn Toaster Wasserkocher Bratpfanne
    Schneebesen Nudelholz Gabel Löffel Messer Tasse Teller Kerze Streichholz Schlüssel Briefkasten Fußmatte Garderobe Blumentopf Gießkanne
    Bügeleisen Nähmaschine Taschenlampe Mülleimer Korkenzieher Dosenöffner Topflappen Dusche Kamin Balkon Dachboden Keller Wäscheklammer`,
  'ein Beruf': `Feuerwehrmann Ärztin Bäcker Friseurin Polizist Lehrerin Gärtner Tischler Pilotin Köchin Astronautin Schauspieler Schornsteinfeger
    Zahnarzt Tierärztin Maurer Dachdecker Elektriker Klempner Briefträger Busfahrerin Kapitän Richterin Detektiv Journalistin Fotograf Metzger
    Schneiderin Bibliothekar Clown Zauberer Imker Förster Landwirtin Hebamme Optikerin Apothekerin Architekt Schäfer`,
  'etwas in der Natur': `Regenbogen Gewitter Wasserfall Vulkan Sonnenblume Löwenzahn Gänseblümchen Tannenzapfen Schneeflocke Nebel Wüste Gletscher
    Insel Strand Wiese Kastanie Eichel Birke Moos Fliegenpilz Brennnessel Efeu Bach Fluss Teich Berggipfel Höhle Sternschnuppe Mond Wolke Hagel
    Eiszapfen Sturm Blitz Donner Morgentau Kleeblatt Tulpe Rose Kaktus Schilf Düne Koralle Lawine Erdbeben Polarlicht Ahorn Farn Sumpf Quelle`,
  'Sport und Spiel': `Fußball Tischtennis Schwimmen Seilspringen Handball Volleyball Klettern Skifahren Schlittschuh Trampolin Minigolf Bogenschießen
    Purzelbaum Handstand Marathon Staffellauf Weitsprung Verstecken Topfschlagen Kissenschlacht Würfel Puzzle Schaukel Rutsche Sandkasten Karussell
    Achterbahn Riesenrad Jojo Drachensteigen Schneeballschlacht Schatzsuche Quiz Kegeln Boxen Judo Rudern Surfen Tauchen Elfmeter Torwart Kreisel`,
  'ein Fahrzeug': `Hubschrauber Flugzeug Lokomotive Straßenbahn Motorrad Fahrrad Traktor Bagger Segelboot Unterseeboot Rakete Heißluftballon Schlitten
    Kutsche Krankenwagen Müllauto Wohnmobil Tretroller Einrad Kanu Fähre Lastwagen Rennwagen Ruderboot Seilbahn Zug Feuerwehrauto Kran Floß Dreirad`,
  'etwas zum Anziehen': `Handschuhe Gummistiefel Regenjacke Pullover Badehose Schal Mütze Strumpfhose Schlafanzug Krawatte Gürtel Sonnenbrille
    Lederhose Unterhemd Socken Sandalen Hausschuhe Kleid Bademantel Weste Zylinder Kopftuch Hosenträger Fliege Poncho Kapuze Turnschuhe Jeans`,
  'etwas am Körper': `Ellenbogen Kniescheibe Augenbraue Zeigefinger Bauchnabel Schulter Nase Ohrläppchen Zunge Daumen Wimper Ferse Kinn Rücken
    Lunge Herz Magen Wirbelsäule Stirn Haare Sommersprossen Backenzahn Handgelenk Schienbein Knie Rippe Muskel Gehirn Wade Hals`,
  'etwas mit Musik': `Schlagzeug Blockflöte Trompete Klavier Gitarre Geige Mundharmonika Akkordeon Xylofon Triangel Kontrabass Saxofon Posaune Harfe Dudelsack
    Orchester Dirigent Notenschlüssel Kopfhörer Lautsprecher Chor Refrain Konzert Kinderlied Melodie Rhythmus Jazz Walzer Zugabe Schallplatte`,
  'ein Land': `Deutschland Österreich Schweiz Frankreich Spanien Portugal Italien Griechenland Norwegen Schweden Finnland Dänemark Polen Tschechien
    Ungarn Kroatien Türkei Ägypten Marokko Südafrika Indien China Japan Australien Neuseeland Brasilien Argentinien Mexiko Kanada Island Irland
    Belgien Luxemburg Slowenien Peru Kuba Kenia Vietnam Thailand Madagaskar`,
  'etwas aus der Schule': `Bleistift Radiergummi Federmäppchen Schultasche Hausaufgaben Klassenfahrt Tafel Kreide Lineal Zirkel Schulhof Pausenbrot
    Zeugnis Mathematik Erdkunde Turnhalle Wandertag Füller Landkarte Heft Wasserfarben Diktat Rechenschieber Ferien Stundenplan Klebstoff Spicker`,
  'etwas zum Feiern': `Geburtstagskuchen Luftballon Weihnachtsbaum Osterhase Konfetti Feuerwerk Adventskalender Nikolaus Girlande Geschenkpapier
    Wunderkerze Silvester Karneval Luftschlange Laterne Hochzeit Lagerfeuer Einladung Schultüte Tanzfläche Lebkuchenhaus Schneemann Osterei Wunschzettel`,
  'etwas zum Bauen': `Hammer Schraubenzieher Kreissäge Zollstock Wasserwaage Bohrmaschine Nagel Dübel Schraube Zange Pinsel Leiter Schubkarre Schaufel
    Spaten Werkzeugkasten Schleifpapier Ziegelstein Zement Holzbrett Baugerüst Axt Feile Farbrolle Klebeband Säge Hobel Amboss`,
  'etwas aus Märchen': `Rotkäppchen Dornröschen Schneewittchen Rapunzel Aschenputtel Rumpelstilzchen Froschkönig Zauberstab Drache Einhorn Hexe Riese
    Zwerg Schloss Prinzessin Ritter Schatztruhe Zaubertrank Kobold Meerjungfrau Siebenmeilenstiefel Lebkuchenhäuschen Fee Räuber Krone Spinnrad Königin`,
};

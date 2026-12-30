/**
 * Lista zmian pokazywana w oknie „Co nowego”.
 * Nowe wydanie dopisujemy NA GÓRZE z nowym, większym `id` (data RRRR-MM-DD,
 * a gdy dwa wydania jednego dnia: RRRR-MM-DD-2). Okno pokaże się raz każdemu,
 * kto grał wcześniej, a potem jest dostępne w Opcjach.
 */
/** `icon`: emoji albo "duel" – znak 1 na 1 (skrzyżowane rzutki, rysowany w SVG). */
export type WhatsNewItem = { icon: string; title: string; text: string };
export type WhatsNewRelease = { id: string; date: string; items: WhatsNewItem[] };

export const RELEASES: WhatsNewRelease[] = [
  {
    id: "2026-12-30",
    date: "30 grudnia",
    items: [
      {
        icon: "🏆",
        title: "Gablota trofeów",
        text: "Po każdym zakończonym sezonie najlepsi dostają trofea: Złotą Rzutkę, Złotego Buta, Rakietę, Błyskawicę i Passę. Najsłabsi też coś dostaną, z przymrużeniem oka. Zobaczysz je na karcie gracza.",
      },
    ],
  },
  {
    id: "2026-12-29",
    date: "29 grudnia",
    items: [
      {
        icon: "❤️",
        title: "Turkish Tournament",
        text: "Nowy rodzaj gry: każdy ma 10 żyć i wylosowany numer 1–20. Trafiaj w numery rywali, lecz się w środku tarczy i zostań ostatni. Poza rankingiem.",
      },
    ],
  },
  {
    id: "2026-12-23-13",
    date: "23 grudnia",
    items: [
      {
        icon: "duel",
        title: "1 na 1 w „Nowa gra”",
        text: "Pojedynki, bilans i rekordy 1 na 1 otworzysz teraz z ekranu „Nowa gra”, razem z innymi rodzajami gier. W ich miejscu na starcie jest gracz miesiąca.",
      },
    ],
  },
  {
    id: "2026-12-23-12",
    date: "23 grudnia",
    items: [
      {
        icon: "📜",
        title: "Serie w meczach turnieju",
        text: "Dotknij rozegranego meczu w turnieju, żeby zobaczyć serie obu graczy po kolei. Działa też dla zakończonych turniejów z historii.",
      },
    ],
  },
  {
    id: "2026-12-23-11",
    date: "23 grudnia",
    items: [
      {
        icon: "📜",
        title: "Przebieg gry w historii",
        text: "Dotknij gry w historii, żeby zobaczyć serie każdego gracza po kolei. Serie za duże są przekreślone. Działa też dla starszych gier.",
      },
    ],
  },
  {
    id: "2026-12-23-10",
    date: "23 grudnia",
    items: [
      {
        icon: "📈",
        title: "Kursy w podglądzie gry",
        text: "W podglądzie gry ligowej i meczu turniejowego widać kurs na wygraną każdego gracza. Im niższy, tym większa szansa. Kursy wyglądają jak u bukmachera, liczą się z wcześniejszych serii, a strzałka pokazuje zmianę po ostatniej serii. To tylko zabawa, bez obstawiania.",
      },
    ],
  },
  {
    id: "2026-12-23-9",
    date: "23 grudnia",
    items: [
      {
        icon: "🔄",
        title: "Turniej „Każdy z każdym”",
        text: "Przy zakładaniu turnieju wybierz „Każdy z każdym” zamiast drabinki. Każda para gra jeden mecz, a tabela zmienia się po każdym z nich. Decydują wygrane, potem bezpośredni mecz i średnia na serię. Przed startem widać, ile będzie meczów.",
      },
    ],
  },
  {
    id: "2026-12-23-8",
    date: "23 grudnia",
    items: [
      {
        icon: "🏆",
        title: "Turniej z drabinką",
        text: "Załóż go na ekranie „Nowa gra”, od 3 osób. Każdy raz potwierdza udział, a aplikacja losuje pary. Zwycięzca meczu przechodzi dalej, a przy nieparzystej liczbie jedna osoba dostaje Dziką Kartę i przechodzi bez meczu. Turniej można rozłożyć na kilka dni, bo najbliższy mecz czeka na ekranie głównym. Nie liczy się do rankingu, a miejsca są w historii gier.",
      },
    ],
  },
  {
    id: "2026-12-23-7",
    date: "23 grudnia",
    items: [
      {
        icon: "📖",
        title: "Zasady gry w podglądzie",
        text: "Oglądasz trwającą grę na swoim telefonie? Dotknij „i” w rogu kolorowej belki, a zobaczysz zasady właśnie tej rozgrywki.",
      },
    ],
  },
  {
    id: "2026-12-23-6",
    date: "23 grudnia",
    items: [
      {
        icon: "🛡️",
        title: "Nowa gra: Wojna drużyn",
        text: "Wybierzesz ją na górze ekranu „Nowa gra”, od 4 osób przy parzystej liczbie graczy. Aplikacja losuje drużyny, a nazwy możesz zmienić. Drużyna schodzi wspólnie do zera z 201, 301, 401 albo 501, a gracze rzucają na zmianę. W rewanżu składy losują się od nowa. Gra nie liczy się do rankingu, a wyniki są w historii.",
      },
    ],
  },
  {
    id: "2026-12-23-5",
    date: "23 grudnia",
    items: [
      {
        icon: "🎯",
        title: "Nowa gra: Snajper",
        text: "Wybierzesz ją na górze ekranu „Nowa gra”. W każdej serii wszyscy celują w to samo wylosowane pole. Trafienie to 1 punkt, double 2, triple 3. Gracie 5, 7 albo 10 serii, a każdy remis rozstrzyga dogrywka. Snajper nie liczy się do rankingu, a wyniki są w historii.",
      },
    ],
  },
  {
    id: "2026-12-23-4",
    date: "23 grudnia",
    items: [
      {
        icon: "⚔️",
        title: "Nowe gry: Killer i Przetrwanie",
        text: "Wybierzesz je na górze ekranu „Nowa gra”. W Killerze każdy ma 3 życia, a po każdej rundzie słabsza połowa traci jedno. W Przetrwaniu co rundę odpada najsłabszy, więc 4 osoby kończą po 3 rundach. Przy remisie jest dogrywka. Te gry nie liczą się do rankingu, a wyniki są w historii.",
      },
    ],
  },
  {
    id: "2026-12-23-3",
    date: "23 grudnia",
    items: [
      {
        icon: "🔔",
        title: "Powiadomienia o zaproszeniu do gry",
        text: "Telefon może dać znać, że ktoś zaprasza Cię do gry ligowej albo 1 na 1, także gdy jest zablokowany. Włącz to w Opcjach › Powiadomienia. Na iPhonie Dart musi być na ekranie początkowym.",
      },
    ],
  },
  {
    id: "2026-12-23-2",
    date: "23 grudnia",
    items: [
      {
        icon: "📶",
        title: "Wynik nie przepadnie bez zasięgu",
        text: "Gdy na koniec gry zabraknie internetu, telefon zapamięta wynik i sam go zapisze, gdy wróci zasięg. Można od razu zacząć rewanż albo zamknąć aplikację.",
      },
    ],
  },
  {
    id: "2026-12-23",
    date: "23 grudnia",
    items: [
      {
        icon: "🎯",
        title: "Kolejność na początku sezonu",
        text: "Gdy rusza nowy sezon i ranking jest jeszcze pusty, kolejność rzucania w pierwszej grze ustawia się według rankingu z poprzedniego sezonu. Od następnej gry liczy się już nowy ranking.",
      },
    ],
  },
  {
    id: "2026-12-21-3",
    date: "21 grudnia",
    items: [
      {
        icon: "📊",
        title: "Statystyki z sezonu albo z całości",
        text: "W Statystykach ligi i na karcie gracza jest przełącznik Sezon / Wszystkie. Domyślnie widać bieżący sezon, a „Wszystkie” pokazuje całą historię jak dotąd. Rekordy wszech czasów nie znikają – są pod rekordami sezonu. Forma, rekordy osobiste i osiągnięcia na karcie gracza liczą się zawsze ze wszystkich gier.",
      },
    ],
  },
  {
    id: "2026-12-21-2",
    date: "21 grudnia",
    items: [
      {
        icon: "🏆",
        title: "Sezony w rankingu",
        text: "Ranking liczy teraz wszystkie gry z bieżącego sezonu, a nie tylko 10 ostatnich. Sezon to kwartał: obecny trwa do końca grudnia, a 1 stycznia rusza nowy i ranking zaczyna się od zera. Wyniki poprzednich sezonów nie znikają – dotknij nazwy sezonu nad rankingiem, żeby je zobaczyć. Organizator może tam też nadać sezonowi własną nazwę.",
      },
    ],
  },
  {
    id: "2026-12-21",
    date: "21 grudnia",
    items: [
      {
        icon: "🏎️",
        title: "Kolejność rzucania z rankingu",
        text: "Kolejność w nowej grze ustawia się teraz sama według rankingu: zaczyna najsłabszy z grających, a najlepsi rzucają na końcu. Gracze bez miejsca w rankingu zaczynają. Organizator może to zmienić w Opcjach › Kolejność rzucania na „Jak w F1” (zaczyna najlepszy) albo „Dowolna” (ręcznie lub 🎲 losowo, jak dotąd). Rewanż też ustawia się według rankingu.",
      },
    ],
  },
  {
    id: "2026-12-17-6",
    date: "17 grudnia",
    items: [
      {
        icon: "🎄",
        title: "Świąteczny wygląd",
        text: "Do Trzech Króli aplikacja jest w zimowych, choinkowych kolorach, logo ma czapkę Mikołaja, a przy wczytywaniu bałwan robi unik przed rzutką. Przy czekaniu na graczy, w podglądzie gry i na wynikach pada śnieg. Nie podoba się? Wyłączysz to w Opcjach › Motyw świąteczny.",
      },
    ],
  },
  {
    id: "2026-12-17-5",
    date: "17 grudnia",
    items: [
      {
        icon: "🐓",
        title: "Weselsze ładowanie",
        text: "Zamiast kręcącego się kółka, gdy aplikacja coś wczytuje, Twoja ikonka przeskakuje nad lecącą rzutką. Kto nie ma ikonki, zobaczy uciekającego koguta.",
      },
    ],
  },
  {
    id: "2026-12-17-4",
    date: "17 grudnia",
    items: [
      {
        icon: "ℹ️",
        title: "Zasady rankingu pod ikonką „i”",
        text: "Przy nagłówku „Ranking” jest teraz mała ikonka „i”. Dotknij jej, a zobaczysz krótko, jak liczymy ranking: które gry się liczą, co znaczy średnie miejsce i strzałki ▲/▼ – z przykładem.",
      },
    ],
  },
  {
    id: "2026-12-17-3",
    date: "17 grudnia",
    items: [
      {
        icon: "🔍",
        title: "Sprawdź swoje serie w podglądzie gry",
        text: "W podglądzie gry na żywo pod listą graczy widać teraz „Twoje serie” – każdą rzutkę i ile zostało po serii, więc łatwo sprawdzić, czy dobrze Ci wpisano. Świeżo wpisana seria świeci przez chwilę na zielono, a przełącznik „Wszystkie” pokazuje serie wszystkich graczy. Z górnej belki zniknęła za to linijka z ostatnią serią – zostało to, co najważniejsze: ile zostało i w co rzucić.",
      },
    ],
  },
  {
    id: "2026-12-17-2",
    date: "17 grudnia",
    items: [
      {
        icon: "🏷️",
        title: "Pełne nazwy w rankingu",
        text: "Ranking zajmuje mniej miejsca na numer i liczby, więc nazwy graczy mieszczą się w całości – a bardzo długa przechodzi do drugiej linii zamiast urywać się na „…”. Nowe nazwy mogą mieć najwyżej 15 znaków (dotychczasowe zostają bez zmian).",
      },
    ],
  },
  {
    id: "2026-12-17",
    date: "17 grudnia",
    items: [
      {
        icon: "👀",
        title: "Znak gracza w podglądzie gry",
        text: "W podglądzie gry na żywo obok „Rzuca …” widać teraz ikonkę albo kolor gracza, który rzuca – od razu wiadomo, kogo kolej.",
      },
    ],
  },
  {
    id: "2026-12-16-7",
    date: "16 grudnia",
    items: [
      {
        icon: "✋",
        title: "Gracze potwierdzają udział w grze",
        text: "Po „Start” każdy wybrany gracz dostaje na swoim telefonie zaproszenie „✓ Gram / Nie gram”. Gra rusza sama, gdy wszyscy potwierdzą – dopiero wtedy można wpisywać punkty. Gracze bez telefonu są potwierdzeni od razu. Kto odmówi, wypada ze składu; na kogoś, kto nie odpowiada, nie trzeba czekać – usuń go z gry przyciskiem ✕. Rewanż też wymaga potwierdzenia.",
      },
    ],
  },
  {
    id: "2026-12-16-6",
    date: "16 grudnia",
    items: [
      {
        icon: "😈",
        title: "14 nowych osiągnięć na wesoło",
        text: "Za sumę kolejki: 101 Dalmatyńczyków (101), Blackjack (21) i VATowiec (23). Za kolejki: Ctrl+C, Ctrl+V (dwie kolejki z rzędu po 0) i „Dziwne, na bazie testowej działało” (pierwsza kolejka meczu za 50+, a następna za 0). W trybie „każda rzutka osobno”: Młodzieżówka (5, 10 i 15), Szatan (6-6-6), Error 404 (4-0-4), Bad Request (4-0-0), Wykręć numer alarmowy (1-1-2), Houston, startujemy! (3-2-1), Myślę binarnie (1-1-0), Firebird 3.0 (3-0-0) i Firebird 5.0 (5-0-0) – liczy się kolejność, 0 to pudło. Liczą się też wcześniej rozegrane gry.",
      },
    ],
  },
  {
    id: "2026-12-16-5",
    date: "16 grudnia",
    items: [
      {
        icon: "🎤",
        title: "Głos także w 1 na 1 i treningach",
        text: "Jeśli masz włączone wpisywanie głosem, przycisk „🎤 Przytrzymaj i mów” jest też w grach 1 na 1 (u tego, kto rzuca) i w treningach. W Celowaniu wystarczy „potrójna, pudło, pojedyncza”, w Dookoła tarczy „trafiona, pudło”, w Kończeniu „udało się” albo „nie”.",
      },
    ],
  },
  {
    id: "2026-12-16-4",
    date: "16 grudnia",
    items: [
      {
        icon: "🏆",
        title: "Gracz i Rozczarowanie miesiąca",
        text: "Co miesiąc wyróżniamy gracza, któremu idzie wyraźnie lepiej niż zwykle (🏆 Gracz miesiąca), i tego, któremu idzie wyraźnie gorzej (😬 Rozczarowanie miesiąca). Porównujemy średnią na serię w miesiącu ze średnią ze wszystkich wcześniejszych gier. Na ekranie głównym widać, kto na razie prowadzi, a w pierwszym tygodniu miesiąca – podsumowanie poprzedniego. Szczegóły i archiwum: Statystyki ligi › Gracz miesiąca.",
      },
    ],
  },
  {
    id: "2026-12-16-3",
    date: "16 grudnia",
    items: [
      {
        icon: "🎤",
        title: "Wyniki głosem (próbnie)",
        text: "Na telefonie, który liczy grę, możesz podawać serie głosem: przytrzymaj „🎤 Przytrzymaj i mów”, powiedz np. „dwa, tripple osiem, double dziewiętnaście” i puść. Aplikacja pyta, czy dobrze usłyszała, i zapisuje dopiero po „Tak”. Klawiatura zostaje, a „⌨️ Ręcznie” wyłącza głos do końca gry. Włączasz w Opcjach › Wpisywanie głosem; tam też „Sprawdź, jak cię słyszę”.",
      },
    ],
  },
  {
    id: "2026-12-16-2",
    date: "16 grudnia",
    items: [
      {
        icon: "💡",
        title: "Podgląd gry nie gasi ekranu",
        text: "Gdy oglądasz trwającą grę na swoim telefonie, ekran już nie gaśnie. Jeśli przez 10 minut nikt nic nie rzuci, telefon znowu może zgasić ekran. Na iPhonie z aplikacją na ekranie początkowym działa od iOS 18.4.",
      },
    ],
  },
  {
    id: "2026-12-16",
    date: "16 grudnia",
    items: [
      {
        icon: "🍸",
        title: "Dwa nowe osiągnięcia",
        text: "„James Bond” za kolejkę pudło, pudło, 7 (0-0-7) i „07 zgłoś się” za pudło, 7, pudło (0-7-0). Liczy się kolejność rzutek i pojedyncze 7. Działają w trybie „każda rzutka osobno” – także dla gier rozegranych wcześniej w tym trybie.",
      },
    ],
  },
  {
    id: "2026-12-15",
    date: "15 grudnia",
    items: [
      {
        icon: "📈",
        title: "Prostsza forma gracza",
        text: "Forma to teraz jedno zdanie: ile rzucasz na serię w 5 ostatnich grach w porównaniu z Twoją normą ze wszystkich gier – i czy grasz lepiej niż zwykle, jak zwykle, czy masz słabszy okres. Pod spodem słupki 10 ostatnich gier z kreską normy. Przycisk „i” wyjaśnia, jak to liczymy. Forma pojawia się po 8 grach.",
      },
    ],
  },
  {
    id: "2026-12-09-4",
    date: "9 grudnia",
    items: [
      {
        icon: "🕑",
        title: "Rzucone punkty w historii gier",
        text: "W Historii gier przy każdym graczu widać, ile punktów rzucił łącznie w tej grze – razem z seriami, które były za dużo.",
      },
    ],
  },
  {
    id: "2026-12-09-3",
    date: "9 grudnia",
    items: [
      {
        icon: "➕",
        title: "Ile łącznie rzuciłeś",
        text: "Na wynikach gry przy każdym graczu widać, ile punktów rzucił łącznie – razem z seriami, które były za dużo i się nie liczyły. Pod klasyfikacją jest też suma całej gry. W 1 na 1 nowy wiersz „rzucone łącznie”. Liczy się także dla starszych gier.",
      },
    ],
  },
  {
    id: "2026-12-09-2",
    date: "9 grudnia",
    items: [
      {
        icon: "✅",
        title: "Widać, że seria jest zapisana",
        text: "W trybie „każda rzutka osobno” po trzeciej rzutce okienka rzutek nie znikają: zostają na zielono z „✓ zapisano” i sumą serii (za dużo – na czerwono), aż następny gracz wpisze swoją pierwszą rzutkę. W okienkach obok pola widać punkty (T19 57, Bull 50), a ostatnia seria przy graczu pokazuje pola, np. T20 · 5 · 1.",
      },
    ],
  },
  {
    id: "2026-12-09",
    date: "9 grudnia",
    items: [
      {
        icon: "⏱",
        title: "Zegar gry",
        text: "Pod „Rzuca …” widać, ile trwa gra – od pierwszej rzutki. Zegar jest też w podglądzie na żywo na telefonach pozostałych graczy i wszędzie pokazuje ten sam czas.",
      },
    ],
  },
  {
    id: "2026-12-01-4",
    date: "1 grudnia",
    items: [
      {
        icon: "🗺️",
        title: "Podsumowanie po treningu",
        text: "Po treningu widzisz, co poszło dobrze, a co do poprawy. W „Dookoła tarczy” kolorowa tarcza pokazuje, ile rzutek zabrało każde pole (niebieskie – szybko, czerwone – wolno), a w Swobodnym – gdzie lądowały rzutki. Celowanie pokazuje celność w kolejnych dziesiątkach rzutek, a Kończenie – które końcówki wchodzą. Do tego porównanie ze średnią z poprzednich treningów. Starsze treningi otworzysz dotknięciem w „Moich treningach”.",
      },
    ],
  },
  {
    id: "2026-12-01-3",
    date: "1 grudnia",
    items: [
      {
        icon: "📡",
        title: "Pewniejsze wczytywanie ligi",
        text: "Ekran „Nie udało się wczytać ligi” przy wejściu do aplikacji nie powinien już wyskakiwać. Gdy sieć albo serwer chwilę się zastanawiają, aplikacja po prostu dłużej się ładuje i sama próbuje jeszcze raz, a bez połączenia pokazuje ostatnio wczytany ranking i odświeża go, gdy sieć wróci.",
      },
    ],
  },
  {
    id: "2026-12-01-2",
    date: "1 grudnia",
    items: [
      {
        icon: "🔄",
        title: "Trening na każdym Twoim urządzeniu",
        text: "Zaczęty trening widać teraz także na Twoim drugim urządzeniu (np. telefon i komputer) – „Wznów trening” pozwala go tam dokończyć. Bez internetu trening działa jak dotąd i dogra się później. Gdy rzucisz na obu naraz, aplikacja zapyta, którą wersję zachować.",
      },
    ],
  },
  {
    id: "2026-12-01",
    date: "1 grudnia",
    items: [
      {
        icon: "duel",
        title: "W 1 na 1 zaczyna wyzwany",
        text: "Pierwszą grę 1 na 1 zawsze zaczyna osoba, którą zaprosisz – nie trzeba już wybierać, kto zaczyna. Rewanż jak dotąd zaczyna przegrany.",
      },
    ],
  },
  {
    id: "2026-11-30-2",
    date: "30 listopada",
    items: [
      {
        icon: "👥",
        title: "Gra ligowa od 3 graczy",
        text: "Nową grę ligową zaczniesz, gdy wybierzesz co najmniej 3 graczy. Sam zagraj trening, a we dwóch – 1 na 1: oba są pod ręką na ekranie „Nowa gra”. Trwające gry i dotychczasowe wyniki zostają bez zmian.",
      },
    ],
  },
  {
    id: "2026-11-30",
    date: "30 listopada",
    items: [
      {
        icon: "⏸",
        title: "Przerwa w treningu",
        text: "W treningu jest teraz strzałka ‹ – wychodzi na start, a trening czeka. Wracasz przyciskiem „Wznów trening”. ✕ nadal przerywa trening bez zapisu.",
      },
      {
        icon: "📶",
        title: "Trening bez zasięgu",
        text: "Słaby internet nie zasłania już treningu. Gdy zapis na koniec się nie uda, „Gotowe” i „Jeszcze raz” najpierw zapytają, zamiast skasować wynik.",
      },
    ],
  },
  {
    id: "2026-11-27-8",
    date: "27 listopada",
    items: [
      {
        icon: "duel",
        title: "Nowy znak 1 na 1",
        text: "Gry 1 na 1 mają teraz własny znak: dwie skrzyżowane rzutki zamiast mieczy.",
      },
    ],
  },
  {
    id: "2026-11-27-7",
    date: "27 listopada",
    items: [
      {
        icon: "👆",
        title: "Widać każde stuknięcie",
        text: "Przyciski po dotknięciu na chwilę błyskają, a stuknięte pole tarczy się podświetla. W treningach pod wynikiem widać ostatnie rzuty, także pudła, a najnowszy „wyskakuje”, więc od razu wiesz, że rzutka się zapisała. Telefony z Androidem dodatkowo krótko wibrują.",
      },
    ],
  },
  {
    id: "2026-11-27-5",
    date: "27 listopada",
    items: [
      {
        icon: "📈",
        title: "Forma gracza",
        text: "Na karcie gracza (dotknij go w rankingu) jest nowa sekcja „Forma”. Pokazuje, czy w 5 ostatnich grach rzucasz lepiej (↗), gorzej (↘) czy podobnie (→) niż w 5 wcześniejszych, na podstawie średniej na serię. Liczą się gry ligowe i 1 na 1, a wykres pokazuje 10 ostatnich gier. Forma pojawia się po 6 grach. Ranking zostaje bez zmian.",
      },
    ],
  },
  {
    id: "2026-11-27-4",
    date: "27 listopada",
    items: [
      {
        icon: "🎯",
        title: "Klikalna tarcza",
        text: "Rzutki możesz teraz wpisywać, klikając w pola tarczy zamiast w przyciski 1–20. Na komputerze i tablecie tarcza włącza się sama, na telefonie wybierzesz ją w Opcjach › Wpisywanie rzutek. Pola, którymi kończysz, świecą na zielono, a czarny pierścień z numerami to pudło. Na telefonie przytrzymaj palec, żeby zobaczyć lupę, i puść na właściwym polu.",
      },
    ],
  },
  {
    id: "2026-11-27-3",
    date: "27 listopada",
    items: [
      {
        icon: "🤝",
        title: "Bilans z rywalami",
        text: "Ekran „1 na 1” pokazuje teraz Twój bilans, listę rywali i Twoje rekordy 1 na 1. Dotknij rywala, żeby zobaczyć Ty vs on: kto prowadzi, serię wygranych, średnie, najlepsze serie i ostatnie wspólne gry.",
      },
      {
        icon: "📈",
        title: "Rekordy 1 na 1",
        text: "Gry 1 na 1 mają własne rekordy: najlepsza seria, najszybsza wygrana i średnia meczu. Pobijesz rekord, to od razu zobaczysz dymek.",
      },
    ],
  },
  {
    id: "2026-11-27-2",
    date: "27 listopada",
    items: [
      {
        icon: "duel",
        title: "Gry 1 na 1",
        text: "Nowy przycisk „1 na 1” na starcie. Wybierz rywala z ligi, a zaproszenie wyskoczy w jego aplikacji. Każdy wpisuje swoje rzutki na swoim telefonie, gdy ma kolej, a drugi widzi je na żywo. Te gry nie liczą się do rankingu ligi i widzicie je tylko wy dwoje. Kogoś spoza ligi zaprosisz za pierwszym razem linkiem albo kodem QR.",
      },
    ],
  },
  {
    id: "2026-11-27",
    date: "27 listopada",
    items: [
      {
        icon: "🧘",
        title: "Trening swobodny",
        text: "Nowy, pierwszy tryb w Treningu solo: rzucasz, w co chcesz, dotykasz pól jak w grze i kończysz, kiedy chcesz. Na koniec widzisz średnią na serię i najlepszą serię, a w „Moje treningi” – rzutki, czas i postęp.",
      },
    ],
  },
  {
    id: "2026-11-26-4",
    date: "26 listopada",
    items: [
      {
        icon: "🦆",
        title: "Kolor albo ikonka gracza",
        text: "Wybierz swój kolor albo jedną z 30 ikonek (🐛 ☕ 🤖 💾 🔥…). Ikonka pokazuje się wszędzie zamiast kolorowej kropki. Każdy znak może mieć w lidze tylko jedna osoba. Zmienisz go w Opcjach (⚙️) › Twoja nazwa i znak.",
      },
    ],
  },
  {
    id: "2026-11-26-3",
    date: "26 listopada",
    items: [
      {
        icon: "📈",
        title: "Rekordy",
        text: "Pobijesz swoją najlepszą serię, najszybszą wygraną albo średnią w meczu? Wyskoczy złoty dymek. Rekord całej ligi zobaczą wszyscy w podglądzie. Twoje rekordy są na karcie gracza.",
      },
      {
        icon: "🎯",
        title: "Trening solo",
        text: "Nowy przycisk pod „Nowa gra”: Celowanie, Dookoła tarczy i Kończenie. Treningi widzisz tylko Ty i nie liczą się do rankingu, statystyk ligi ani osiągnięć.",
      },
    ],
  },
  {
    id: "2026-11-26-2",
    date: "26 listopada",
    items: [
      {
        icon: "🏆",
        title: "Osiągnięcia",
        text: "75 osiągnięć do zdobycia. Nowe wyskakuje w dymku w trakcie gry (także na Twoim telefonie w podglądzie), a po grze widać je pod wynikami.",
      },
      {
        icon: "🗂️",
        title: "Galeria osiągnięć",
        text: "Na karcie gracza (dotknij gracza w rankingu) jest kafelek „Osiągnięcia”. W środku zdobyte i te do zdobycia, z postępem. Za dotychczasowe gry już coś na Ciebie czeka!",
      },
    ],
  },
  {
    id: "2026-11-26",
    date: "26 listopada",
    items: [
      {
        icon: "✏️",
        title: "Zmiana nazwy",
        text: "Swoją nazwę zmienisz w Opcjach (zębatka). Organizator może też zmienić nazwę innym w panelu ligi. Nazwy w lidze nie mogą się powtarzać.",
      },
      {
        icon: "👻",
        title: "Nieaktywni gracze",
        text: "Usunięci gracze zostają ze starą nazwą, wyszarzeni w rankingu i liście graczy. Nie da się ich wybrać do nowej gry.",
      },
    ],
  },
  {
    id: "2026-11-24",
    date: "24 listopada",
    items: [
      {
        icon: "🎯",
        title: "Podpowiedź, jak skończyć",
        text: "Gdy da się zamknąć grę, pod wynikiem pojawi się np. „kończ: T20 + D20” – najkrótsza droga do mety.",
      },
      {
        icon: "🟩",
        title: "Pola 1–20 zamiast cyfr",
        text: "W trybie rzutek dotykasz pola, a rzutka zapisuje się od razu. Pod spodem Double, Triple, Pudło, 25 i Bull. Pola, którymi kończysz grę, świecą na zielono.",
      },
      {
        icon: "↶",
        title: "Duży przycisk Cofnij",
        text: "Pomyłka? Jedno dotknięcie cofa ostatnią rzutkę – także z serii, która już się zapisała.",
      },
      {
        icon: "⏱",
        title: "Czas gry",
        text: "Liczymy, ile trwała gra. Przy zwycięzcy widać „+m:ss od mety”, a czasy są na wynikach i w historii.",
      },
      {
        icon: "📊",
        title: "Statystyki ligi",
        text: "Nowy ekran z rekordami, tarczą trafień całej ligi lub wybranego gracza, czasami gier i ulubionymi dniami gry.",
      },
      {
        icon: "⚡",
        title: "Szybszy podgląd na innych telefonach",
        text: "Wynik na telefonach pozostałych graczy odświeża się szybciej i od razu po powrocie do aplikacji.",
      },
    ],
  },
];

export const LATEST_ID = RELEASES[0].id;
export const SEEN_KEY = "dart:whatsNewSeen";

/** Klucze, które świadczą, że na tym telefonie ktoś już korzystał z aplikacji. */
const PAST_USE_KEYS = [
  "dart:game",
  "dart:lastPlayerIds",
  "dart:seenFinished",
  "dart:theme",
  "dart:voice",
  "dart:installHintHidden",
];

/** Wydania, których użytkownik jeszcze nie widział (najnowsze pierwsze). */
export function unseenReleases(seen: string | null): WhatsNewRelease[] {
  if (!seen) return RELEASES;
  return RELEASES.filter((r) => r.id.localeCompare(seen, "en", { numeric: true }) > 0);
}

export type WhatsNewDay = { key: string; date: string; items: WhatsNewItem[] };

/**
 * Łączy wydania z tego samego dnia (kolejne wpisy o tej samej dacie) w jedną
 * grupę – na ekranie jeden nagłówek daty na dzień. Kolejność bez zmian.
 */
export function groupByDay(releases: WhatsNewRelease[]): WhatsNewDay[] {
  const days: WhatsNewDay[] = [];
  for (const r of releases) {
    const last = days[days.length - 1];
    if (last && last.date === r.date) last.items.push(...r.items);
    else days.push({ key: r.id, date: r.date, items: [...r.items] });
  }
  return days;
}

/**
 * Czy pokazać okno. Nowej osobie (pierwsza wizyta) nie pokazujemy – od razu
 * zapamiętujemy najnowszą wersję. Kto grał przed wprowadzeniem okna
 * (brak znacznika, ale są inne ślady), zobaczy je raz.
 */
export function shouldShow(seen: string | null, usedBefore: boolean): boolean {
  if (seen === null) return usedBefore;
  return unseenReleases(seen).length > 0;
}

export function readSeen(): { seen: string | null; usedBefore: boolean } {
  try {
    const seen = localStorage.getItem(SEEN_KEY);
    const usedBefore = PAST_USE_KEYS.some((k) => localStorage.getItem(k) !== null);
    return { seen, usedBefore };
  } catch {
    return { seen: LATEST_ID, usedBefore: false };
  }
}

export function markSeen() {
  try {
    localStorage.setItem(SEEN_KEY, LATEST_ID);
  } catch {}
}

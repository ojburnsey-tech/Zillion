type Row = [canonical: string, rarity: number, ...aliases: string[]];

interface GeneralBank {
  prompt: string;
  short: string;
  group: string;
  note?: string;
  source: string;
  rows: Row[];
}

// The rows are ordered from familiar answers to deep cuts for this audience.
function byFamiliarity(names: string[]): Row[] {
  return names.map((name, index) => {
    const [canonical, ...aliases] = name.split('|');
    const rarity = index === names.length - 1 ? 100 : Math.round(index * 94 / (names.length - 1));
    return [canonical, rarity, ...aliases];
  });
}

export const generalBanks: GeneralBank[] = [
  {
    prompt: 'Which films are in Pixar’s feature-film catalogue through 2026? Give one title.',
    short: 'Pixar films',
    group: 'film',
    source: 'https://www.pixar.com/feature-films/',
    rows: byFamiliarity([
      'Toy Story|Toy Story 1', 'Finding Nemo', 'Cars|Cars 1', 'Inside Out|Inside Out 1',
      'The Incredibles|Incredibles|Incredibles 1', 'Up', 'Monsters, Inc.|Monsters Inc|Monsters Incorporated',
      'Ratatouille', 'WALL-E|Wall E|Walle', 'Coco', 'Toy Story 2', 'Toy Story 3', 'Finding Dory',
      'Inside Out 2', 'Toy Story 4', 'Incredibles 2|The Incredibles 2', 'Brave', 'Cars 2',
      'Toy Story 5', 'Soul', 'Monsters University', 'Luca', 'Turning Red', 'A Bug’s Life|Bugs Life',
      'Cars 3', 'Elemental', 'Lightyear', 'Hoppers', 'Onward', 'The Good Dinosaur', 'Elio',
    ]),
  },
  {
    prompt: 'Which clubs have played a Premier League match since its 1992 launch? Give one name.',
    short: 'Premier League clubs',
    group: 'football',
    note: 'Includes former top-flight clubs from the Premier League era.',
    source: 'https://www.myfootballfacts.com/premier-league/all-time-premier-league/all-time-premier-league-points-statistics/',
    rows: byFamiliarity([
      'Manchester United|Man United|Man Utd', 'Liverpool', 'Arsenal', 'Chelsea',
      'Manchester City|Man City', 'Tottenham Hotspur|Tottenham|Spurs', 'Everton', 'Newcastle United|Newcastle',
      'Aston Villa|Villa', 'West Ham United|West Ham', 'Leicester City|Leicester', 'Leeds United|Leeds',
      'Nottingham Forest|Notts Forest', 'Southampton', 'Crystal Palace|Palace', 'Brighton & Hove Albion|Brighton',
      'Fulham', 'Wolverhampton Wanderers|Wolves|Wolverhampton', 'Blackburn Rovers|Blackburn',
      'Sunderland', 'AFC Bournemouth|Bournemouth', 'Burnley', 'Brentford', 'Coventry City|Coventry',
      'Middlesbrough|Boro', 'West Bromwich Albion|West Brom|WBA', 'Stoke City|Stoke', 'Sheffield United|Sheff United',
      'Norwich City|Norwich', 'Ipswich Town|Ipswich', 'Bolton Wanderers|Bolton', 'Sheffield Wednesday|Sheff Wednesday',
      'Watford', 'Portsmouth|Pompey', 'Derby County|Derby', 'Swansea City|Swansea',
      'Birmingham City|Birmingham', 'Queens Park Rangers|QPR', 'Wigan Athletic|Wigan', 'Hull City|Hull',
      'Cardiff City|Cardiff', 'Wimbledon|Wimbledon FC', 'Luton Town|Luton', 'Charlton Athletic|Charlton',
      'Reading', 'Huddersfield Town|Huddersfield', 'Oldham Athletic|Oldham', 'Blackpool',
      'Bradford City|Bradford', 'Barnsley', 'Swindon Town|Swindon',
    ]),
  },
  {
    prompt: 'Which drivers won the Formula 1 Drivers’ Championship from 1950 to 2025? Give one name.',
    short: 'F1 champions',
    group: 'sport',
    source: 'https://www.formula1.com/en/latest/article/the-beginners-guide-to-the-f1-drivers-championship.53MjXJzTDxQnfxfoCLnxNZ',
    rows: byFamiliarity([
      'Lewis Hamilton|Hamilton', 'Michael Schumacher|Schumacher', 'Max Verstappen|Verstappen',
      'Ayrton Senna|Senna', 'Sebastian Vettel|Vettel', 'Lando Norris|Norris', 'Fernando Alonso|Alonso',
      'Niki Lauda|Lauda', 'Jenson Button|Button', 'Kimi Räikkönen|Raikkonen', 'Alain Prost|Prost',
      'Nigel Mansell|Mansell', 'James Hunt', 'Jackie Stewart', 'Juan Manuel Fangio|Fangio',
      'Mika Häkkinen|Hakkinen', 'Nico Rosberg', 'Damon Hill', 'Jim Clark', 'Graham Hill',
      'Mario Andretti|Andretti', 'Jacques Villeneuve|Villeneuve', 'Nelson Piquet|Piquet',
      'Jack Brabham|Brabham', 'Emerson Fittipaldi|Fittipaldi', 'John Surtees|Surtees',
      'Keke Rosberg', 'Alan Jones', 'Jody Scheckter|Scheckter', 'Alberto Ascari|Ascari',
      'Jochen Rindt|Rindt', 'Giuseppe Farina|Nino Farina|Farina', 'Phil Hill',
      'Mike Hawthorn|Hawthorn', 'Denny Hulme|Denis Hulme|Hulme',
    ]),
  },
  {
    prompt: 'Give one official state capital from the 50 US states.',
    short: 'US state capitals',
    group: 'geography',
    source: 'https://www2.census.gov/programs-surveys/cffr/technical-documentation/user-notes/fes-reports/cffr95.pdf#page=99',
    rows: byFamiliarity([
      'Boston', 'Austin', 'Atlanta', 'Denver', 'Phoenix', 'Honolulu', 'Nashville', 'Sacramento',
      'Salt Lake City|SLC', 'Indianapolis|Indy', 'Albany', 'Raleigh', 'Columbus', 'Oklahoma City|OKC',
      'Richmond', 'Olympia', 'Madison', 'Santa Fe', 'Juneau', 'Tallahassee', 'Boise', 'Hartford', 'Springfield',
      'Trenton', 'Des Moines', 'Baton Rouge', 'Providence', 'Saint Paul|St Paul', 'Little Rock', 'Harrisburg',
      'Charleston', 'Jackson', 'Montgomery', 'Columbia', 'Annapolis', 'Topeka', 'Lincoln',
      'Jefferson City', 'Lansing', 'Salem', 'Cheyenne', 'Concord', 'Carson City', 'Helena',
      'Frankfort', 'Dover', 'Augusta', 'Bismarck', 'Montpelier', 'Pierre',
    ]),
  },
  {
    prompt: 'Which national teams played at the 2022 men’s World Cup? Give one team.',
    short: '2022 World Cup teams',
    group: 'football',
    source: 'https://www.fifa.com/en/articles/ten-queries-about-qatar-2022-world-cup/',
    rows: byFamiliarity([
      'Argentina', 'France', 'England', 'Brazil', 'Germany', 'Spain', 'Portugal', 'Qatar',
      'United States|USA|US', 'Netherlands|Holland', 'Japan', 'Mexico', 'Wales', 'Croatia', 'Belgium',
      'Morocco', 'Australia', 'Canada', 'Saudi Arabia', 'Denmark', 'Poland', 'Switzerland',
      'South Korea|Korea Republic|Republic of Korea', 'Uruguay', 'Senegal', 'Iran|IR Iran',
      'Ghana', 'Cameroon', 'Serbia', 'Ecuador', 'Costa Rica', 'Tunisia',
    ]),
  },
  {
    prompt: 'Which countries sent an entry to the main Eurovision Song Contest by 2026? Give one.',
    short: 'Eurovision countries',
    group: 'music',
    note: 'Includes historical entrants.',
    source: 'https://www.eurovision.com/eurovision-song-contest/countries/',
    rows: byFamiliarity([
      'United Kingdom|UK|Great Britain|Britain', 'Ireland', 'Sweden', 'France', 'Germany|West Germany',
      'Italy', 'Spain', 'Ukraine', 'Australia', 'Finland', 'Norway', 'Greece', 'Netherlands|Holland',
      'Switzerland', 'Israel', 'Denmark', 'Austria', 'Belgium', 'Poland', 'Portugal', 'Iceland',
      'Russia', 'Türkiye|Turkey', 'Croatia', 'Czechia|Czech Republic', 'Serbia', 'Romania', 'Hungary',
      'Latvia', 'Lithuania', 'Estonia', 'Cyprus', 'Malta', 'Slovenia', 'Bulgaria', 'Albania', 'Armenia',
      'Azerbaijan', 'Georgia', 'Luxembourg', 'Moldova', 'Montenegro', 'North Macedonia|Macedonia|FYR Macedonia',
      'Bosnia and Herzegovina|Bosnia', 'Slovakia', 'Andorra', 'Yugoslavia', 'Belarus',
      'San Marino', 'Monaco', 'Serbia and Montenegro', 'Morocco',
    ]),
  },
];

// Player pool for IPL Auction War Room.
// Format: [name, role, overseas(1/0), game rating, category]
// Roles: BAT, WK (wicket-keeper), AR (all-rounder), BOWL
// Ratings are made-up game ratings for fun, not official statistics.
const RAW = [
// ---- Marquee ----
["Virat Kohli","BAT",0,96,"marquee"],["Rohit Sharma","BAT",0,93,"marquee"],
["Jasprit Bumrah","BOWL",0,96,"marquee"],["MS Dhoni","WK",0,90,"marquee"],
["Hardik Pandya","AR",0,91,"marquee"],["Rashid Khan","AR",1,94,"marquee"],
["Jos Buttler","WK",1,93,"marquee"],["Pat Cummins","BOWL",1,91,"marquee"],
["Shubman Gill","BAT",0,92,"marquee"],["Rishabh Pant","WK",0,92,"marquee"],
["Sunil Narine","AR",1,91,"marquee"],["Travis Head","BAT",1,92,"marquee"],
["Abhishek Sharma","BAT",0,90,"marquee"],["Sanju Samson","WK",0,89,"marquee"],
["Andre Russell","AR",1,90,"marquee"],["Mitchell Starc","BOWL",1,90,"marquee"],
// ---- Batters ----
["Suryakumar Yadav","BAT",0,91,"bat"],["Yashasvi Jaiswal","BAT",0,90,"bat"],
["KL Rahul","WK",0,90,"bat"],["Shreyas Iyer","BAT",0,89,"bat"],
["Ruturaj Gaikwad","BAT",0,88,"bat"],["Tilak Varma","BAT",0,87,"bat"],
["Rinku Singh","BAT",0,86,"bat"],["Sai Sudharsan","BAT",0,88,"bat"],
["David Miller","BAT",1,87,"bat"],["Heinrich Klaasen","WK",1,90,"bat"],
["Nicholas Pooran","WK",1,90,"bat"],["Phil Salt","WK",1,88,"bat"],
["Devdutt Padikkal","BAT",0,82,"bat"],["Ajinkya Rahane","BAT",0,82,"bat"],
["Nitish Rana","BAT",0,83,"bat"],["Karun Nair","BAT",0,81,"bat"],
["Shimron Hetmyer","BAT",1,84,"bat"],["Tim David","BAT",1,85,"bat"],
["Dewald Brevis","BAT",1,85,"bat"],["Tristan Stubbs","WK",1,85,"bat"],
["Rovman Powell","BAT",1,83,"bat"],["Manish Pandey","BAT",0,80,"bat"],
["Rahul Tripathi","BAT",0,81,"bat"],["Deepak Hooda","BAT",0,80,"bat"],
// ---- Wicket-keepers ----
["Ishan Kishan","WK",0,87,"wk"],["Quinton de Kock","WK",1,87,"wk"],
["Devon Conway","WK",1,86,"wk"],["Dhruv Jurel","WK",0,84,"wk"],
["Jitesh Sharma","WK",0,84,"wk"],["Prabhsimran Singh","WK",0,84,"wk"],
["Ryan Rickelton","WK",1,84,"wk"],["Josh Inglis","WK",1,85,"wk"],
["Anuj Rawat","WK",0,79,"wk"],["KS Bharat","WK",0,79,"wk"],
["Vishnu Vinod","WK",0,78,"wk"],["Urvil Patel","WK",0,80,"wk"],
// ---- All-rounders ----
["Ravindra Jadeja","AR",0,91,"ar"],["Axar Patel","AR",0,88,"ar"],
["Glenn Maxwell","AR",1,88,"ar"],["Marcus Stoinis","AR",1,87,"ar"],
["Mitchell Marsh","AR",1,88,"ar"],["Cameron Green","AR",1,88,"ar"],
["Sam Curran","AR",1,86,"ar"],["Liam Livingstone","AR",1,86,"ar"],
["Shivam Dube","AR",0,86,"ar"],["Venkatesh Iyer","AR",0,85,"ar"],
["Washington Sundar","AR",0,85,"ar"],["Krunal Pandya","AR",0,84,"ar"],
["Rachin Ravindra","AR",1,86,"ar"],["Glenn Phillips","AR",1,86,"ar"],
["Wanindu Hasaranga","AR",1,86,"ar"],["Marco Jansen","AR",1,85,"ar"],
["Deepak Chahar","AR",0,84,"ar"],["Shardul Thakur","AR",0,83,"ar"],
["Ravichandran Ashwin","AR",0,86,"ar"],["Nitish Kumar Reddy","AR",0,84,"ar"],
["Abdul Samad","AR",0,81,"ar"],["Shahbaz Ahmed","AR",0,81,"ar"],
["Azmatullah Omarzai","AR",1,84,"ar"],["Romario Shepherd","AR",1,83,"ar"],
// ---- Bowlers ----
["Mohammed Siraj","BOWL",0,89,"bowl"],["Arshdeep Singh","BOWL",0,88,"bowl"],
["Kuldeep Yadav","BOWL",0,89,"bowl"],["Varun Chakravarthy","BOWL",0,89,"bowl"],
["Josh Hazlewood","BOWL",1,89,"bowl"],["Kagiso Rabada","BOWL",1,89,"bowl"],
["Trent Boult","BOWL",1,88,"bowl"],["Jofra Archer","BOWL",1,88,"bowl"],
["Yuzvendra Chahal","BOWL",0,87,"bowl"],["Mohammed Shami","BOWL",0,87,"bowl"],
["Harshit Rana","BOWL",0,86,"bowl"],["Prasidh Krishna","BOWL",0,86,"bowl"],
["Noor Ahmad","BOWL",1,87,"bowl"],["Matheesha Pathirana","BOWL",1,87,"bowl"],
["Anrich Nortje","BOWL",1,86,"bowl"],["Lockie Ferguson","BOWL",1,85,"bowl"],
["Bhuvneshwar Kumar","BOWL",0,85,"bowl"],["Avesh Khan","BOWL",0,84,"bowl"],
["Ravi Bishnoi","BOWL",0,85,"bowl"],["T Natarajan","BOWL",0,84,"bowl"],
["Adam Zampa","BOWL",1,85,"bowl"],["Maheesh Theekshana","BOWL",1,84,"bowl"],
["Gerald Coetzee","BOWL",1,84,"bowl"],["Nathan Ellis","BOWL",1,84,"bowl"],
["Mukesh Kumar","BOWL",0,83,"bowl"],["Khaleel Ahmed","BOWL",0,83,"bowl"],
["Sandeep Sharma","BOWL",0,83,"bowl"],["Akash Deep","BOWL",0,83,"bowl"],
["Umran Malik","BOWL",0,82,"bowl"],["Mayank Yadav","BOWL",0,84,"bowl"],
["Alzarri Joseph","BOWL",1,83,"bowl"],["Mark Wood","BOWL",1,85,"bowl"],
// ---- Young / uncapped ----
["Vaibhav Suryavanshi","BAT",0,84,"young"],["Ayush Mhatre","BAT",0,82,"young"],
["Priyansh Arya","BAT",0,83,"young"],["Digvesh Rathi","BOWL",0,83,"young"],
["Vipraj Nigam","AR",0,82,"young"],["Anshul Kamboj","BOWL",0,82,"young"],
["Nehal Wadhera","BAT",0,82,"young"],["Shashank Singh","BAT",0,83,"young"],
["Ashutosh Sharma","BAT",0,82,"young"],["Ramandeep Singh","AR",0,81,"young"],
["Sameer Rizvi","BAT",0,80,"young"],["Kumar Kushagra","WK",0,79,"young"],
["Robin Minz","WK",0,78,"young"],["Harsh Dubey","AR",0,80,"young"],
["Suryansh Shedge","AR",0,79,"young"],["Manav Suthar","BOWL",0,79,"young"],
["Yash Thakur","BOWL",0,80,"young"],["Rasikh Salam","BOWL",0,80,"young"],
["Mohsin Khan","BOWL",0,81,"young"],["Naman Dhir","AR",0,81,"young"],
];

function basePrice(rating, category) {
  if (category === "marquee") return 2;
  if (category === "young") return rating >= 83 ? 0.5 : 0.3;
  if (rating >= 90) return 2;
  if (rating >= 87) return 1.5;
  if (rating >= 84) return 1;
  return 0.5;
}

const PLAYERS = RAW.map((p, i) => ({
  id: "p" + (i + 1),
  name: p[0], role: p[1], overseas: !!p[2], rating: p[3],
  category: p[4], base: basePrice(p[3], p[4]),
}));

module.exports = { PLAYERS };

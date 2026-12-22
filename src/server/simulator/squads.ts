export type Squad = { team: string; batters: string[]; bowlers: string[] };

export const SQUADS: Record<string, Squad> = {
  "Mumbai Strikers": {
    team: "Mumbai Strikers",
    batters: [
      "Rohan Mehta", "Aarav Desai", "Kunal Joshi", "Vikram Rane", "Siddharth Kale",
      "Nikhil Pawar", "Aditya Shinde", "Pranav Naik", "Yash Gokhale", "Omkar Patil", "Tanmay Sawant",
    ],
    bowlers: ["Omkar Patil", "Tanmay Sawant", "Yash Gokhale", "Pranav Naik", "Aditya Shinde"],
  },
  "Chennai Kings": {
    team: "Chennai Kings",
    batters: [
      "Arjun Krishnan", "Karthik Iyer", "Naveen Raman", "Suresh Pillai", "Dinesh Varma",
      "Bala Subramani", "Ravi Chandran", "Murali Nair", "Harish Babu", "Senthil Kumar", "Vijay Anand",
    ],
    bowlers: ["Senthil Kumar", "Vijay Anand", "Harish Babu", "Murali Nair", "Ravi Chandran"],
  },
};

export function squadFor(team: string): Squad {
  const s = SQUADS[team];
  if (!s) throw new Error(`No squad defined for team "${team}"`);
  return s;
}
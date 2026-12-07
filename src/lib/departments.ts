export type Course = {
  code: string;
  name: string;
  ects: number | null;
  lecture: number | null;
  tutorial: number | null;
  lab: number | null;
  homeStudy?: number;
};

export type Semester = {
  year: number;
  semester: 1 | 2;
  ectsTotal: number;
  courses: Course[];
};

export type Stream = {
  slug: string;
  name: string;
  abbreviation: string;
  description: string;
  semesters: Semester[];
};

export type Department = {
  slug: string;
  name: string;
  description: string;
  coreSemesters: Semester[];
  streams: Stream[];
};

const course = (
  code: string,
  name: string,
  ects: number | null,
  lecture: number | null,
  tutorial: number | null,
  lab: number | null,
  homeStudy?: number
): Course => ({
  code,
  name,
  ects,
  lecture,
  tutorial,
  lab,
  ...(homeStudy === undefined ? {} : { homeStudy }),
});

const semester = (
  year: number,
  semesterNumber: 1 | 2,
  ectsTotal: number,
  courses: Course[]
): Semester => ({
  year,
  semester: semesterNumber,
  ectsTotal,
  courses,
});

const internship = course("SECT-4431", "Industry Internship", 30, 0, 0, 400, 350);
const philosophy = course(
  "Phil 3011",
  "Philosophy of Science and Ethics",
  5,
  32,
  16,
  0
);
const projectI = course("SECT-5441", "Project I", 7, 0, 0, 128);
const projectII = course("SECT-5442", "Project II", 7, 0, 0, 128);

const internshipSemesters = () =>
  semester(4, 2, 35, [internship, philosophy]);

export const DEPARTMENTS: Department[] = [
  {
    slug: "software-engineering",
    name: "Software Engineering and Computing Technology",
    description: "Five-year program · foundation courses and four specialization streams",
    coreSemesters: [
      semester(1, 1, 30, [
        course("FLEn-1011", "Communicative English Language Skill I", 5, 32, 48, 0),
        course("Math-1011", "Mathematics for Natural Sciences", 5, 32, 48, 0),
        course("LOCT 1011", "Critical Thinking", 5, 32, 48, 0),
        course("Psch 1011", "General Psychology", 5, 32, 48, 0),
        course("Phys 1011", "General Physics", 5, 32, 16, 48),
        course("SpSc 1011", "Physical Fitness", null, 32, null, null),
        course("GeES-1011", "Geography of Ethiopia and the Horn", 5, 32, 48, 0),
      ]),
      semester(1, 2, 33, [
        course("FLEn-1012", "Communicative English Language Skill II", 5, 32, 48, 0),
        course("Anth 1012", "Social Anthropology", 4, 32, 16, 0),
        course("Math 1041", "Applied Mathematics I", 5, 32, 48, 0),
        course("MGMT 1012", "Entrepreneurship", 5, 32, 48, 0),
        course("EmTe-1012", "Introduction to Emerging Technologies", 5, 32, 16, 48),
        course("MCIE 1012", "Moral and Civic Education", 4, 32, 16, 0),
        course("SECT 1082", "Computer Programming", 5, 32, 16, 48),
      ]),
      semester(2, 1, 35, [
        course("MEng-2061", "Engineering Drawing", 5, 32, 16, 48),
        course("CEng-2051", "Engineering Mechanics I (Statics)", 5, 32, 48, 0),
        course("Stat-2171", "Probability and Statistics for Engineers", 5, 48, 32, 0),
        course("Math-2041", "Applied Mathematics II", 7, 48, 48, 0),
        course("GITr-1012", "Global Trends", 4, 32, 16, 0),
        course("Econ-1011", "Economics", 5, 32, 48, 0),
        course("SNIE-1012", "Inclusiveness", 4, 32, 16, 0),
      ]),
      semester(2, 2, 34, [
        course("Math-2042", "Applied Mathematics III", 7, 48, 48, 0),
        course("SECT-2171", "Fundamentals of Networking", 5, 32, 16, 48),
        course("SECT-2161", "Fundamentals of Database", 5, 32, 16, 48),
        course("SECT-2101", "Object Oriented Programming", 5, 32, 16, 48),
        course("SECT-3092", "Discrete Mathematics", 5, 32, 16, 48),
        course("SECT-3091", "Fundamentals of Data Structure and Algorithm Analysis", 7, 48, 32, 48),
      ]),
      semester(3, 1, 29, [
        course("SECT-2121", "Fundamentals of Electrical Circuits and Electronics", 5, 32, 16, 48),
        course("SECT-2111", "Fundamentals of Software Engineering", 5, 32, 16, 48),
        course("SECT-3122", "Computer Organizations and Architecture", 7, 48, 32, 48),
        course("SECT-3131", "Human Computer Interaction", 5, 32, 16, 48),
        course("SECT-3112", "Web Design and Programming", 7, 48, 32, 48),
      ]),
      semester(3, 2, 29, [
        course("SECT-3151", "Fundamentals of AI", 5, 32, 16, 48),
        course("SECT-3141", "Fundamentals of Cybersecurity", 5, 32, 16, 48),
        course("SECT-3132", "Computer Graphics", 5, 32, 16, 48),
        course("SECT-3113", "Mobile Application Development", 7, 32, 16, 48),
        course("SECT-3082", "Operating Systems and System Programming", 7, 48, 32, 48),
      ]),
    ],
    streams: [
      {
        slug: "software-engineering",
        name: "Software Engineering",
        abbreviation: "SE",
        description: "Software architecture, development, testing, and delivery",
        semesters: [
          semester(4, 1, 31, [
            course("SECT-4181", "Requirement Engineering, Architecture and Design", 7, 48, 32, 48),
            course("SECT-4451", "Machine Learning and Big Data", 5, 32, 16, 48),
            course("SECT-4141", "Fundamentals of Distributed Systems", 7, 48, 32, 48),
            course("SECT-4231", "Software Project Management", 5, 32, 16, 32),
            course("SECT-4221", "Enterprise Application Development", 7, 48, 16, 48),
          ]),
          internshipSemesters(),
          semester(5, 1, 24, [
            course("SECT-5221", "Advanced Database Systems", 7, 48, 32, 48),
            course("SECT-5XXX", "Elective I", 5, null, null, null),
            course("SECT-5241", "Pervasive Computing", 5, 32, 16, 48),
            projectI,
          ]),
          semester(5, 2, 29, [
            course("SECT-4461", "Cloud Computing and Security", 5, 32, 16, 32),
            course("SECT-5191", "Software Testing, Verification and Quality Assurance", 7, 48, 16, 48),
            course("SECT-5XXX", "Elective II", 5, null, null, null),
            course("SECT-5201", "Selected Topics in Software Engineering", 5, 32, 16, 32),
            projectII,
          ]),
        ],
      },
      {
        slug: "information-technology",
        name: "Information Technology",
        abbreviation: "IT",
        description: "Enterprise systems, networks, data, and information security",
        semesters: [
          semester(4, 1, 29, [
            course("SECT-4211", "Enterprise Systems and Network Administration", 7, 48, 32, 48),
            course("SECT-4271", "Database Administration and Security", 7, 32, 16, 48),
            course("SECT-4291", "Data Mining and Analytics", 5, 32, 16, 48),
            course("SECT-4231", "Software Project Management", 5, 32, 16, 48),
            course("SECT-4281", "E-business Strategy and Development", 5, 32, 16, 32),
          ]),
          internshipSemesters(),
          semester(5, 1, 29, [
            course("SECT-4141", "Fundamentals of Distributed Systems", 7, 48, 32, 48),
            course("SECT-4461", "Cloud Computing and Security", 5, 32, 16, 32),
            course("SECT-5XXX", "Elective I", 5, 32, 16, 48),
            course("SECT-5291", "Information Retrieval", 5, 32, 16, 32),
            projectI,
          ]),
          semester(5, 2, 24, [
            course("SECT-5381", "Ethical Hacking and Penetration Testing", 7, 32, 16, 32),
            course("SECT-5261", "Selected Topics in Information Technology", 5, 32, 16, 32),
            course("SECT-5XXX", "Elective II", 5, 32, 16, 48),
            projectII,
          ]),
        ],
      },
      {
        slug: "artificial-intelligence",
        name: "Artificial Intelligence",
        abbreviation: "AI",
        description: "Machine learning, intelligent systems, and applied AI",
        semesters: [
          semester(4, 1, 32, [
            course("SECT-4341", "Mathematics for AI", 5, 32, 16, 48),
            course("SECT-4231", "Software Project Management", 5, 32, 16, 48),
            course("SECT-4321", "Social Network Analysis", 5, 32, 16, 48),
            course("SECT-4301", "Introduction to Robotics and Intelligent Systems", 5, 32, 16, 48),
            course("SECT-4331", "Machine Learning", 7, 48, 32, 48),
            course("SECT-4342", "Programming for AI", 5, 32, 16, 32),
          ]),
          internshipSemesters(),
          semester(5, 1, 27, [
            course("SECT-5311", "Selected Topics in AI", 5, 32, 16, 32),
            course("SECT-5XXX", "Elective I", 5, 32, 16, 48),
            course("SECT-5441", "Project I", 7, 48, 32, 48),
            course("SECT-5332", "Deep Learning", 5, 32, 16, 32),
            course("SECT-5303", "Machine Intelligence", 5, 32, 16, 32),
          ]),
          semester(5, 2, 24, [
            course("SECT-5302", "Computer Vision", 7, 32, 16, 32),
            course("SECT-5333", "Reinforcement Learning", 5, 32, 16, 48),
            course("SECT-5442", "Project II", 7, 48, 32, 48),
            course("SECT-5XXX", "Elective II", 5, 32, 16, 32),
          ]),
        ],
      },
      {
        slug: "cyber-security",
        name: "Cyber Security",
        abbreviation: "CS",
        description: "Network defense, cryptography, forensics, and security practice",
        semesters: [
          semester(4, 1, 27, [
            course("SECT-4381", "Enterprise Systems and Network Security", 7, 48, 32, 48),
            course("SECT-4371", "Cryptographic Concepts and Applications", 5, 32, 16, 48),
            course("SECT-4451", "Machine Learning and Big Data", 5, 32, 16, 32),
            course("SECT-4351", "Software Project Management", 5, 32, 16, 48),
            course("SECT-4461", "Cloud Computing Security", 5, 32, 16, 48),
          ]),
          internshipSemesters(),
          semester(5, 1, 29, [
            course("SECT-5381", "Ethical Hacking and Penetration Testing", 7, 48, 32, 48),
            course("SECT-5361", "Computer Crime and Digital Forensics", 5, 32, 16, 48),
            course("SECT-5391", "Software Security", 5, 32, 16, 48),
            course("SECT-5XXX", "Elective I", 5, 32, 16, 48),
            course("SECT-5441", "Project I", 7, 48, 32, 48),
          ]),
          semester(5, 2, 24, [
            course("SECT-5351", "Information Systems Security, Audit and Compliance", 7, 32, 16, 48),
            course("SECT-5XXX", "Elective II", 5, 32, 16, 48),
            course("SECT-5401", "Selected Topics in Cyber Security", 5, 32, 16, 48),
            course("SECT-5442", "Project II", 7, 48, 32, 48),
          ]),
        ],
      },
    ],
  },
];

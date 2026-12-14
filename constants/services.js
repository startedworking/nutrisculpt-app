import {
  faDumbbell,
  faPersonWalking,
  faHeartPulse,
  faUserGroup,
  faBook,
} from "@fortawesome/free-solid-svg-icons";

export const SERVICE_CATEGORIES = [
  {
    slug: "strength-fitness-performance",
    title: "Personal Training & Strength Development",
    icon: "Dumbbell",
    description:
      "Build strength with one-to-one coaching for your first lifting sessions, a specific goal or a return to regular training.",
    shortDescription:
      "Personalized strength training and goal-focused programming.",
    detail:
      "If your goal is your first pull-up, I’d like to know why you picked it. Then we’ll try a version you can control today. I’ll show you how to tell when you’re ready to use a little less help.",
    areas: [
      {
        title: "Strength & Resistance Training",
        description:
          "Learn how to set up and practise lifts such as squats, rows and deadlifts. I’ll give you feedback and help you choose a weight you can handle with control.",
      },
      {
        title: "Goal-Based Fitness Coaching",
        description:
          "Work toward something specific, such as your first pull-up, a stronger deadlift or being fit enough for an upcoming trek. I’ll help you break the goal into steps you can practise each week.",
      },
      {
        title: "Personalized Workout Programming",
        description:
          "Get a plan for the gym or for home, with exercises, sets and repetitions that fit your starting point. We can adjust it when your schedule or equipment changes.",
      },
    ],
  },
  {
    slug: "metabolic-bone-health",
    title: "Exercise for Special Populations & Health-Focused Fitness",
    icon: "HeartPulse",
    description:
      "Exercise coaching shaped by your health, your current ability and what you want to do in everyday life.",
    shortDescription:
      "Individualized exercise support for health considerations, complementary to medical care.",
    detail:
      "I’ll ask how you feel on an ordinary day and what changes on a difficult one. We’ll use that to decide how much to do and when to adjust. I’ll take guidance from your healthcare team into account and discuss whether screening or medical clearance is needed before you start.",
    areasHeading: "Who I can help",
    areasNote:
      "I also offer age-appropriate exercise for children and teens to practise movement skills and develop an exercise habit. A parent or guardian can get in touch to discuss coaching options.",
    areas: [
      {
        title: "Metabolic Health Exercise Support",
        description:
          "If you’re living with a metabolic, cardiovascular or respiratory condition, we can work toward a practical goal such as walking for longer or building up to a regular exercise routine.",
      },
      {
        title: "Strength & Balance for Daily Life",
        description:
          "I coach older adults and people living with bone, joint or neurological conditions. We might practise getting up from the floor, work on balance or build strength with a joint limitation in mind.",
      },
      {
        title: "Returning to Exercise",
        description:
          "If you’re ready to be more active after cancer treatment or surgery, I can help you return to exercise gradually, following the advice you’ve received from your healthcare team.",
      },
    ],
  },
  {
    slug: "pain-posture-movement",
    title: "Movement, Posture & Functional Fitness",
    icon: "PersonWalking",
    description:
      "Build the mobility, balance and strength you use to climb stairs, carry bags and move through your day.",
    shortDescription:
      "Move better and stand taller with posture, mobility, and movement support.",
    detail:
      "If getting up from the floor feels difficult, I’ll ask which part gives you trouble. Is it getting onto one knee, pushing yourself up or finding your balance? We can practise that part together at a pace that feels manageable.",
    areas: [
      {
        title: "Mobility & Postural Awareness",
        description:
          "Practise moving through a range you can control and finding positions that feel comfortable for the task, such as sitting at work, reaching for a shelf or lifting at the gym.",
      },
      {
        title: "Functional Strength for Daily Living",
        description:
          "Use step-ups, carries and other suitable movements to practise the strength and balance required for everyday tasks.",
      },
      {
        title: "Movement Coaching for Common Discomforts",
        description:
          "If a back, shoulder or knee concern affects how you exercise, we can explore ways to adapt the movement. Follow your healthcare team’s guidance for assessment and treatment.",
      },
    ],
  },
  {
    slug: "functional-fitness-life-stages",
    title: "Athletic Performance & Conditioning",
    icon: "UserGroup",
    description:
      "Strength and conditioning for your sport, whether you train recreationally or are preparing for a competition.",
    shortDescription:
      "Strength and conditioning for athletic performance goals.",
    detail:
      "If you play on Sundays, I want to know how your legs feel on Monday. We’ll plan strength work and conditioning around your sport, practice sessions and recovery so you have time for the game you love.",
    areas: [
      {
        title: "Athletic Strength & Power",
        description:
          "Use resistance training and, where suitable, explosive movements to practise producing force for actions such as jumping, sprinting or throwing.",
      },
      {
        title: "Endurance & Conditioning",
        description:
          "Build a session around the effort your sport requires, such as repeated bursts of work with recovery between them or a longer stretch of steady activity.",
      },
      {
        title: "Speed, Agility & Sport Readiness",
        description:
          "Practise accelerating, slowing down or changing direction with drills matched to the way you move in your sport.",
      },
    ],
  },
  {
    slug: "fitness-education-independence",
    title: "Fitness Education & Independent Training",
    icon: "Book",
    description:
      "Learn to choose exercises, practise good technique and put together a workout you can do on your own.",
    shortDescription:
      "Learn to train with confidence — technique, programming, and independence.",
    detail:
      "What if the machine you wanted is taken? How do you know when to add weight? As we work towards the goals that brought you here, I’ll help you think through decisions like these.",
    areasHeading: "I want you to know what to do when I’m not there.",
    areasNote:
      "You can focus on these skills over three to six months or work on them during ongoing one-to-one coaching. We’ll go at your pace.",
    areas: [
      {
        title: "Exercise Fundamentals & Technique",
        heading: "Learn",
        description:
          "We’ll practise the basic movements together. I’ll show you how to set up the equipment and check your technique. We’ll find a routine you enjoy and can keep up.",
      },
      {
        title: "Training Principles & Progression",
        heading: "Understand",
        description:
          "We’ll talk through what each exercise is for and why it suits you. You’ll learn how much resistance to use and how to tell when to increase it or ease back.",
      },
      {
        title: "Independent Workout Planning",
        heading: "Become independent",
        description:
          "You’ll plan sessions around the equipment you have at home or in the gym. We’ll track your progress and review your notes together so you can decide what to change next.",
      },
    ],
    nutrition:
      "I cover general nutrition and everyday healthy eating. We can talk through what calories and macronutrients mean and how to make sense of them in the meals you already eat.",
  },
];

export const QUALIFICATIONS = [
  { name: "ACSM-India Credentialed Personal Trainer" },
  { name: "Special Population Exercise Certification" },
];

export const GOAL_DISCOVERY_OPTIONS = [
  {
    id: "build-strength",
    label: "Build strength and improve fitness.",
    categorySlug: "strength-fitness-performance",
  },
  {
    id: "posture-movement",
    label: "Improve posture, mobility or movement.",
    categorySlug: "pain-posture-movement",
  },
  {
    id: "health-concern",
    label: "Get exercise support for a health-related concern.",
    categorySlug: "metabolic-bone-health",
  },
  {
    id: "physical-independence",
    label: "Improve everyday physical independence.",
    categorySlug: "functional-fitness-life-stages",
  },
  {
    id: "train-independently",
    label: "Learn to train independently.",
    categorySlug: "fitness-education-independence",
  },
  {
    id: "event-goal",
    label: "Prepare for an event or specific fitness goal.",
    categorySlug: "strength-fitness-performance",
  },
];

export const CATEGORY_ICONS = {
  Dumbbell: faDumbbell,
  PersonWalking: faPersonWalking,
  HeartPulse: faHeartPulse,
  UserGroup: faUserGroup,
  Book: faBook,
};

export const ENQUIRY_SERVICE_OPTIONS = [
  {
    value: "strength-fitness-performance",
    label: "Personal Training & Strength Development",
  },
  {
    value: "metabolic-bone-health",
    label: "Exercise for Special Populations & Health-Focused Fitness",
  },
  {
    value: "pain-posture-movement",
    label: "Movement, Posture & Functional Fitness",
  },
  {
    value: "functional-fitness-life-stages",
    label: "Athletic Performance & Conditioning",
  },
  {
    value: "fitness-education-independence",
    label: "Fitness Education & Independent Training",
  },
  {
    value: "not-sure",
    label: "Not Sure Yet — Help Me Choose",
  },
];

export const ENQUIRY_CATEGORY_ALLOWLIST = new Set(
  ENQUIRY_SERVICE_OPTIONS.map((option) => option.value)
);

// Goal-to-service mapping for transformation page
export const GOAL_TO_SERVICE_MAP = {
  strength: "strength-fitness-performance",
  health: "metabolic-bone-health",
  function: "pain-posture-movement",
  athletic: "functional-fitness-life-stages",
  independent: "fitness-education-independence",
  unsure: "not-sure",
};

export const GOAL_ALLOWLIST = new Set(Object.keys(GOAL_TO_SERVICE_MAP));

export const GOAL_LABELS = {
  strength: "Build strength and general fitness",
  health: "Improve health-focused fitness",
  function: "Move better and improve daily function",
  athletic: "Improve athletic conditioning",
  independent: "Learn to train independently",
  unsure: "Not sure yet",
};

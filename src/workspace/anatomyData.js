/**
 * anatomyData.js
 *
 * Verified clinical anatomical metadata, layer groupings, and quiz question banks
 * mapped directly to the exact sub-mesh node names inside our BodyParts3D,
 * TotalSegmentator, and Khronos GLB models.
 *
 * Educational reference only — not for clinical diagnosis.
 */

export const MODEL_LAYERS = {
  brain: [
    { id: 'cortex', label: 'Cerebral Lobes' },
    { id: 'limbic', label: 'Limbic System' },
    { id: 'hindbrain', label: 'Brainstem & Cerebellum' },
    { id: 'ventricles', label: 'Ventricular System' },
  ],
  heart: [
    { id: 'chambers', label: 'Cardiac Chambers' },
    { id: 'vessels', label: 'Great Vessels' },
    { id: 'coronaries', label: 'Coronary Arteries' },
  ],
  lungs: [
    { id: 'right-lung', label: 'Right Lung Segments' },
    { id: 'left-lung', label: 'Left Lung Segments' },
    { id: 'airways', label: 'Trachea & Bronchial Tree' },
  ],
  skeleton: [
    { id: 'cranium', label: 'Cranium & Jaw' },
    { id: 'axial', label: 'Spine & Thorax' },
    { id: 'upper-limbs', label: 'Upper Limbs' },
    { id: 'lower-limbs', label: 'Pelvis & Lower Limbs' },
  ],
  ribcage: [
    { id: 'sternum', label: 'Sternum' },
    { id: 'cartilage', label: 'Costal Cartilages' },
    { id: 'ribs', label: 'Thoracic Ribs (1–12)' },
  ],
  skull: [],
};

const BRAIN_STRUCTURES = {
  'left-frontal': {
    name: 'Left Frontal Lobe',
    layerId: 'cortex',
    fn: 'Executive planning, voluntary motor control (right side), and expressive speech (Broca area).',
    description: 'Anterior cerebral lobe of the left hemisphere situated rostral to the central sulcus and superior to the lateral fissure.',
  },
  'right-frontal': {
    name: 'Right Frontal Lobe',
    layerId: 'cortex',
    fn: 'Executive decision-making, attention regulation, and voluntary motor control of the left side of the body.',
    description: 'Anterior lobe of the right cerebral hemisphere housing the primary motor cortex and prefrontal association areas.',
  },
  'left-parietal': {
    name: 'Left Parietal Lobe',
    layerId: 'cortex',
    fn: 'Somatosensory processing (touch, pain, proprioception) for the right body and mathematical/language integration.',
    description: 'Situated posterior to the central sulcus and superior to the occipital and temporal lobes on the left side.',
  },
  'right-parietal': {
    name: 'Right Parietal Lobe',
    layerId: 'cortex',
    fn: 'Visuospatial awareness, body schema navigation, and somatosensory perception from the left side of the body.',
    description: 'Right superior-posterior cerebral lobe integrating tactile and spatial sensory streams.',
  },
  'left-temporal': {
    name: 'Left Temporal Lobe',
    layerId: 'cortex',
    fn: 'Auditory perception, spoken language comprehension (Wernicke area), and verbal memory encoding.',
    description: 'Inferolateral lobe beneath the Sylvian fissure on the left hemisphere.',
  },
  'right-temporal': {
    name: 'Right Temporal Lobe',
    layerId: 'cortex',
    fn: 'Auditory processing, facial and visual object recognition, prosody, and nonverbal memory.',
    description: 'Inferolateral lobe of the right cerebral hemisphere adjacent to the temporal bone.',
  },
  'left-occipital': {
    name: 'Left Occipital Lobe',
    layerId: 'cortex',
    fn: 'Primary and associative visual processing for the right visual hemifield.',
    description: 'Posterior pole of the left cerebral hemisphere containing the calcarine sulcus and primary visual cortex (V1).',
  },
  'right-occipital': {
    name: 'Right Occipital Lobe',
    layerId: 'cortex',
    fn: 'Primary and associative visual processing for the left visual hemifield.',
    description: 'Posterior pole of the right cerebral hemisphere dedicated to color, motion, and form perception.',
  },
  'left-hippocampus': {
    name: 'Left Hippocampus',
    layerId: 'limbic',
    fn: 'Consolidation of short-term verbal and episodic memories into long-term storage.',
    description: 'Curved medial temporal limbic structure nestled along the floor of the inferior horn of the left lateral ventricle.',
  },
  'right-hippocampus': {
    name: 'Right Hippocampus',
    layerId: 'limbic',
    fn: 'Spatial navigation, cognitive mapping, and nonverbal episodic memory consolidation.',
    description: 'Deep C-shaped limbic structure within the right medial temporal lobe.',
  },
  midbrain: {
    name: 'Midbrain (Mesencephalon)',
    layerId: 'hindbrain',
    fn: 'Visual and auditory reflexes, eye movement coordination, arousal, and dopamine motor modulation.',
    description: 'Superior segment of the brainstem bridging the diencephalon above with the pons below.',
  },
  pons: {
    name: 'Pons',
    layerId: 'hindbrain',
    fn: 'Relays cortical signals to the cerebellum, regulates sleep/respiratory rhythm, and houses cranial nerves V–VIII.',
    description: 'Prominent ventral bulge of the brainstem positioned between the midbrain and medulla oblongata.',
  },
  medulla: {
    name: 'Medulla Oblongata',
    layerId: 'hindbrain',
    fn: 'Autonomic control of heart rate, blood pressure, breathing, and swallowing reflexes.',
    description: 'Inferior brainstem stalk continuous with the spinal cord at the foramen magnum.',
  },
  cerebellum: {
    name: 'Cerebellum',
    layerId: 'hindbrain',
    fn: 'Fine motor coordination, posture, balance, and motor learning.',
    description: 'Tightly folded hindbrain structure seated in the posterior cranial fossa dorsal to the pons and medulla.',
  },
  'left-lateral-ventricle': {
    name: 'Left Lateral Ventricle',
    layerId: 'ventricles',
    fn: 'Produces and circulates cerebrospinal fluid (CSF) cushioning and nourishing the left cerebral hemisphere.',
    description: 'Largest C-shaped CSF cavity inside the left cerebrum, draining via the interventricular foramen into the third ventricle.',
  },
  'right-lateral-ventricle': {
    name: 'Right Lateral Ventricle',
    layerId: 'ventricles',
    fn: 'Produces and circulates cerebrospinal fluid (CSF) within the right cerebral hemisphere.',
    description: 'Paired C-shaped CSF chamber extending through the frontal, occipital, and temporal horns.',
  },
  'third-ventricle': {
    name: 'Third Ventricle',
    layerId: 'ventricles',
    fn: 'Midline CSF conduit between the left and right thalami connecting lateral ventricles to the cerebral aqueduct.',
    description: 'Narrow vertical midline diencephalic cavity containing choroid plexus.',
  },
  'cerebral-aqueduct': {
    name: 'Cerebral Aqueduct (of Sylvius)',
    layerId: 'ventricles',
    fn: 'Channels cerebrospinal fluid through the midbrain from the third to the fourth ventricle.',
    description: 'Slender canal traversing the dorsal midbrain; clinically vulnerable to obstructive hydrocephalus.',
  },
  'fourth-ventricle': {
    name: 'Fourth Ventricle',
    layerId: 'ventricles',
    fn: 'Distributes CSF from the cerebral aqueduct into the subarachnoid space and central spinal canal.',
    description: 'Tent-shaped midline cavity located between the pons/medulla anteriorly and the cerebellum posteriorly.',
  },
};

const HEART_STRUCTURES = {
  'right-atrium': {
    name: 'Right Atrium',
    layerId: 'chambers',
    fn: 'Receives deoxygenated systemic venous blood from the venae cavae and houses the sinoatrial (SA) pacemaker node.',
    description: 'Upper right receiving chamber of the heart delivering blood across the tricuspid valve into the right ventricle.',
  },
  'left-atrium': {
    name: 'Left Atrium',
    layerId: 'chambers',
    fn: 'Receives freshly oxygenated blood from the four pulmonary veins and pumps it into the left ventricle.',
    description: 'Posterior-superior left chamber separated from the left ventricle by the mitral (bicuspid) valve.',
  },
  'right-ventricle': {
    name: 'Right Ventricle',
    layerId: 'chambers',
    fn: 'Pumps deoxygenated blood through the pulmonary valve into the pulmonary trunk toward the lungs.',
    description: 'Anterior-inferior crescentic chamber forming most of the sternocostal surface of the heart.',
  },
  'left-ventricle': {
    name: 'Left Ventricle',
    layerId: 'chambers',
    fn: 'Generates high systemic arterial pressure to pump oxygenated blood through the aortic valve to the entire body.',
    description: 'Thick-walled conical chamber forming the cardiac apex.',
  },
  'ventricular-wall': {
    name: 'Ventricular Myocardium',
    layerId: 'chambers',
    fn: 'Provides the primary contractile muscular force driving both pulmonary and systemic cardiac output.',
    description: 'Dense striated cardiac muscle envelope surrounding the right and left ventricular cavities.',
  },
  'ascending-aorta': {
    name: 'Ascending Aorta',
    layerId: 'vessels',
    fn: 'Carries high-pressure oxygenated blood upward from the left ventricle and gives rise to the coronary arteries.',
    description: 'Initial ~5 cm segment of the systemic aorta emerging intrapericardially from the aortic root.',
  },
  'aortic-arch': {
    name: 'Aortic Arch',
    layerId: 'vessels',
    fn: 'Distributes oxygenated blood via the brachiocephalic, left common carotid, and left subclavian arteries.',
    description: 'Curved superior continuation of the ascending aorta arching posteriorly over the left main bronchus.',
  },
  'pulmonary-trunk': {
    name: 'Pulmonary Trunk',
    layerId: 'vessels',
    fn: 'Transports deoxygenated blood from the right ventricle before bifurcating into left and right pulmonary arteries.',
    description: 'Wide arterial vessel ascending obliquely anterior to the aortic root.',
  },
  'superior-vena-cava': {
    name: 'Superior Vena Cava',
    layerId: 'vessels',
    fn: 'Returns deoxygenated venous blood from the head, neck, upper limbs, and thorax into the right atrium.',
    description: 'Large valveless systemic vein formed by the confluence of the right and left brachiocephalic veins.',
  },
  'left-coronary': {
    name: 'Left Coronary Artery',
    layerId: 'coronaries',
    fn: 'Supplies oxygenated blood to the left atrium, left ventricle, and anterior interventricular septum.',
    description: 'Epicardial arterial tree branching into the left anterior descending (LAD) and circumflex arteries.',
  },
  'right-coronary': {
    name: 'Right Coronary Artery',
    layerId: 'coronaries',
    fn: 'Perfuses the right atrium, right ventricle, SA/AV conduction nodes, and inferior cardiac wall.',
    description: 'Courses along the right atrioventricular groove supplying marginal and posterior descending branches.',
  },
};

// Official BodyParts3D 4.3 / FMA 3.0 bronchopulmonary segment & airway mapping
const LUNG_STRUCTURES = {
  FMA7394: {
    name: 'Trachea',
    layerId: 'airways',
    fn: 'Conducts inhaled and exhaled air between the larynx and the primary bronchi while preventing airway collapse.',
    description: 'Midline fibromuscular tube reinforced by 16–20 C-shaped hyaline cartilage rings terminating at the carina.',
  },
  FMA26661: {
    name: 'Right Bronchial Tree',
    layerId: 'airways',
    fn: 'Distributes air from the carina into the three lobes and ten bronchopulmonary segments of the right lung.',
    description: 'Shorter, wider, and more vertical primary bronchus dividing into superior, middle, and inferior lobar branches.',
  },
  FMA26662: {
    name: 'Left Bronchial Tree',
    layerId: 'airways',
    fn: 'Distributes air from the carina beneath the aortic arch into the two lobes of the left lung.',
    description: 'Longer, narrower primary bronchus branching into superior and inferior lobar bronchi.',
  },
  FMA7338: {
    name: 'Right Apical Segment (S1)',
    layerId: 'right-lung',
    fn: 'Gas exchange at the superior apex of the right upper lobe.',
    description: 'Superior-most bronchopulmonary segment of the right superior lobe projecting above the first rib.',
  },
  FMA7339: {
    name: 'Right Posterior Segment (S2)',
    layerId: 'right-lung',
    fn: 'Alveolar oxygenation within the posterosuperior right upper lobe.',
    description: 'Posterior bronchopulmonary segment of the right superior lobe.',
  },
  FMA7359: {
    name: 'Right Anterior Segment (S3)',
    layerId: 'right-lung',
    fn: 'Alveolar gas exchange in the anterosuperior right thorax.',
    description: 'Anterior segment of the right superior lobe resting above the horizontal fissure.',
  },
  FMA7361: {
    name: 'Right Lateral Segment (S4)',
    layerId: 'right-lung',
    fn: 'Gas exchange within the lateral aspect of the right middle lobe.',
    description: 'Lateral bronchopulmonary segment of the right middle lobe.',
  },
  FMA7360: {
    name: 'Right Medial Segment (S5)',
    layerId: 'right-lung',
    fn: 'Gas exchange within the medial right middle lobe adjacent to the right cardiac border.',
    description: 'Medial bronchopulmonary segment of the right middle lobe.',
  },
  FMA7366: {
    name: 'Right Superior Basal Segment (S6)',
    layerId: 'right-lung',
    fn: 'Alveolar ventilation in the apex of the right inferior lobe.',
    description: 'Superior segment of the right lower lobe positioned just inferior to the oblique fissure.',
  },
  FMA7364: {
    name: 'Right Anterior Basal Segment (S8)',
    layerId: 'right-lung',
    fn: 'Basal gas exchange above the anterolateral right hemidiaphragm.',
    description: 'Anterior basal bronchopulmonary segment of the right inferior lobe.',
  },
  FMA7363: {
    name: 'Right Lateral Basal Segment (S9)',
    layerId: 'right-lung',
    fn: 'Basal alveolar exchange along the lateral right costodiaphragmatic recess.',
    description: 'Lateral basal segment of the right inferior lobe.',
  },
  FMA7362: {
    name: 'Right Posterior Basal Segment (S10)',
    layerId: 'right-lung',
    fn: 'Dependent basal gas exchange in the posterior right lower lobe.',
    description: 'Largest basal segment occupying the posterior-inferior portion of the right lung.',
  },
  FMA7372: {
    name: 'Left Apicoposterior Segment (S1+2)',
    layerId: 'left-lung',
    fn: 'Gas exchange across the fused apical and posterior apex of the left upper lobe.',
    description: 'Superior-posterior bronchopulmonary segment of the left superior lobe.',
  },
  FMA7373: {
    name: 'Left Anterior Segment (S3)',
    layerId: 'left-lung',
    fn: 'Alveolar ventilation in the anterosuperior left chest.',
    description: 'Anterior bronchopulmonary segment of the left superior lobe.',
  },
  FMA7374: {
    name: 'Superior Lingular Segment (S4)',
    layerId: 'left-lung',
    fn: 'Gas exchange in the upper lingula adjacent to the left cardiac notch.',
    description: 'Upper division of the lingula (left-lung homologue of the right middle lobe).',
  },
  FMA7375: {
    name: 'Inferior Lingular Segment (S5)',
    layerId: 'left-lung',
    fn: 'Gas exchange along the inferior cardiac notch of the left lung.',
    description: 'Lower lingular segment of the left superior lobe bordering the pericardium.',
  },
  FMA7376: {
    name: 'Left Superior Segment (S6)',
    layerId: 'left-lung',
    fn: 'Alveolar gas exchange at the superior apex of the left lower lobe.',
    description: 'Posterior-superior segment of the left inferior lobe below the oblique fissure.',
  },
  FMA7378: {
    name: 'Left Anterior Basal Segment (S8)',
    layerId: 'left-lung',
    fn: 'Ventilation above the anterior left hemidiaphragm.',
    description: 'Anteromedial basal bronchopulmonary segment of the left inferior lobe.',
  },
  FMA7379: {
    name: 'Left Lateral Basal Segment (S9)',
    layerId: 'left-lung',
    fn: 'Basal gas exchange along the left lateral costodiaphragmatic margin.',
    description: 'Lateral basal segment of the left lower lobe.',
  },
  FMA7380: {
    name: 'Left Posterior Basal Segment (S10)',
    layerId: 'left-lung',
    fn: 'Dependent gas exchange in the posterobasal left lower lobe.',
    description: 'Posterior basal bronchopulmonary segment of the left inferior lobe.',
  },
};

function classifySkeletonBone(rawName) {
  const lower = rawName.toLowerCase();
  let cleaned = rawName.replace(/[_-]+/g, ' ').trim();
  const sideMatch = cleaned.match(/^(.*)\s+([lr])$/i);
  if (sideMatch) {
    const prefix = sideMatch[2].toLowerCase() === 'l' ? 'Left' : 'Right';
    cleaned = `${prefix} ${sideMatch[1]}`;
  }
  const title = cleaned.replace(/\b\w/g, (c) => c.toUpperCase());

  if (
    /frontal|parietal|occipital|temporal|sphenoid|ethmoid|nasal|lacrimal|zygomatic|maxilla|palatine|concha|vomer|mandible|hyoid/.test(
      lower
    )
  ) {
    return {
      name: title,
      layerId: 'cranium',
      fn: lower.includes('mandible')
        ? 'Articulates at the temporomandibular joint to support mastication and speech.'
        : 'Protects the brain and sensory organs while providing facial structural support.',
      description: `Cranial or facial skeletal element (${title}) within the cephalic skeleton.`,
    };
  }

  if (/vertebra|atlas|axis|sacrum|disc|sternum|rib|costal/.test(lower)) {
    return {
      name: title,
      layerId: 'axial',
      fn: lower.includes('rib') || lower.includes('sternum')
        ? 'Forms a protective thoracic cage around the heart and lungs while assisting breathing mechanics.'
        : 'Transmits axial body weight and encloses the spinal cord while permitting trunk mobility.',
      description: `Axial skeletal component (${title}) forming the central structural pillar of the trunk.`,
    };
  }

  if (
    /clavicle|scapula|humerus|radius|ulna|scaphoid|lunate|triquetral|pisiform|trapez|capitate|hamate|metacarpal|thumb|finger/.test(
      lower
    )
  ) {
    return {
      name: title,
      layerId: 'upper-limbs',
      fn: 'Supports shoulder leverage, arm articulation, and dexterous upper-extremity manipulation.',
      description: `Appendicular upper-limb skeletal element (${title}).`,
    };
  }

  return {
    name: title,
    layerId: 'lower-limbs',
    fn: 'Bears body weight, anchors pelvic/leg musculature, and enables upright locomotion.',
    description: `Pelvic or lower-limb appendicular skeletal bone (${title}).`,
  };
}

function classifyRibcageNode(rawName) {
  const lower = rawName.toLowerCase();
  if (lower === 'sternum') {
    return {
      name: 'Sternum (Breastbone)',
      layerId: 'sternum',
      fn: 'Anchors the anterior costal cartilages and clavicles while shielding the heart and great vessels.',
      description: 'Flat anterior midline thoracic bone comprising the manubrium, sternal body, and xiphoid process.',
    };
  }
  if (lower.includes('cartilage')) {
    return {
      name: 'Costal Cartilages',
      layerId: 'cartilage',
      fn: 'Provides elastic anterior attachment between the ribs and sternum so the chest wall can expand during inspiration.',
      description: 'Bars of hyaline cartilage prolonging the anterior ends of the ribs toward the sternum and costal margin.',
    };
  }
  const ribMatch = lower.match(/rib_(left|right)_(\d+)/);
  if (ribMatch) {
    const side = ribMatch[1] === 'left' ? 'Left' : 'Right';
    const num = Number(ribMatch[2]);
    const ribClass = num <= 7 ? 'true (vertebrosternal)' : num <= 10 ? 'false (vertebrochondral)' : 'floating (vertebral)';
    return {
      name: `${side} Rib ${num}`,
      layerId: 'ribs',
      fn: 'Protects thoracic viscera and elevates during inhalation to increase intrathoracic volume.',
      description: `Curved ${ribClass} thoracic rib on the ${side.toLowerCase()} chest wall.`,
    };
  }
  return {
    name: rawName.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    layerId: 'ribs',
    fn: 'Contributes to thoracic wall stability and organ protection.',
    description: 'Thoracic skeletal structure.',
  };
}

/**
 * Resolves rich clinical metadata for any mesh node inside any of the 6 anatomical models.
 */
export function getStructureInfo(modelId, rawNodeName) {
  const raw = (rawNodeName || '').trim();
  const layers = MODEL_LAYERS[modelId] || [];
  const layerLabelFor = (id) => layers.find((l) => l.id === id)?.label || 'Anatomy';

  if (modelId === 'brain' && BRAIN_STRUCTURES[raw]) {
    const entry = BRAIN_STRUCTURES[raw];
    return { id: raw, ...entry, layerLabel: layerLabelFor(entry.layerId) };
  }
  if (modelId === 'heart' && HEART_STRUCTURES[raw]) {
    const entry = HEART_STRUCTURES[raw];
    return { id: raw, ...entry, layerLabel: layerLabelFor(entry.layerId) };
  }
  if (modelId === 'lungs' && LUNG_STRUCTURES[raw]) {
    const entry = LUNG_STRUCTURES[raw];
    return { id: raw, ...entry, layerLabel: layerLabelFor(entry.layerId) };
  }
  if (modelId === 'ribcage') {
    const entry = classifyRibcageNode(raw);
    return { id: raw, ...entry, layerLabel: layerLabelFor(entry.layerId) };
  }
  if (modelId === 'skeleton') {
    const entry = classifySkeletonBone(raw);
    return { id: raw, ...entry, layerLabel: layerLabelFor(entry.layerId) };
  }
  if (modelId === 'skull') {
    return {
      id: raw || 'Skull',
      name: 'Human Cranium & Mandible',
      layerId: 'cranium',
      layerLabel: 'Osteology',
      fn: 'Encloses and protects the brain, orbits, and nasal cavity while anchoring muscles of mastication.',
      description: 'Complete adult human skull mesh; use Cross-Section slicing to inspect internal cranial and orbital anatomy.',
    };
  }

  return {
    id: raw || 'structure',
    name: raw ? raw.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : 'Anatomical Structure',
    layerId: layers[0]?.id || 'default',
    layerLabel: layers[0]?.label || 'Anatomy',
    fn: 'Part of the active anatomical model.',
    description: 'Select individual sub-structures or enable Exploded View to inspect relationships.',
  };
}

export function getModelLayers(modelId) {
  return MODEL_LAYERS[modelId] || [];
}

/**
 * Curated Anatomy Quiz question banks mapped to exact GLB sub-mesh node IDs.
 */
export const QUIZ_BANKS = {
  brain: [
    {
      id: 'q-brain-cerebellum',
      targetName: 'Cerebellum',
      prompt: 'Identify the structure responsible for balance, posture, and fine motor coordination.',
      acceptedIds: ['cerebellum'],
      hint: 'Located posteriorly beneath the occipital lobes behind the brainstem.',
    },
    {
      id: 'q-brain-frontal',
      targetName: 'Frontal Lobe (Left or Right)',
      prompt: 'Point to a Frontal Lobe — the center for executive planning and voluntary motor output.',
      acceptedIds: ['left-frontal', 'right-frontal'],
      hint: 'Located at the anterior (front) pole of the cerebrum.',
    },
    {
      id: 'q-brain-pons',
      targetName: 'Pons',
      prompt: 'Locate the Pons — the prominent ventral brainstem bridge relaying signals to the cerebellum.',
      acceptedIds: ['pons'],
      hint: 'Look centrally on the anterior brainstem, just above the medulla.',
    },
    {
      id: 'q-brain-temporal',
      targetName: 'Temporal Lobe (Left or Right)',
      prompt: 'Identify a Temporal Lobe — essential for auditory processing and memory.',
      acceptedIds: ['left-temporal', 'right-temporal'],
      hint: 'Positioned laterally beneath the frontal and parietal lobes.',
    },
    {
      id: 'q-brain-medulla',
      targetName: 'Medulla Oblongata',
      prompt: 'Select the Medulla Oblongata — the lower brainstem stalk regulating heart rate and breathing.',
      acceptedIds: ['medulla'],
      hint: 'Found at the inferior base of the brainstem directly below the pons.',
    },
  ],
  heart: [
    {
      id: 'q-heart-aortic-arch',
      targetName: 'Aortic Arch',
      prompt: 'Locate the Aortic Arch — the curved superior vessel distributing oxygenated blood to the head and arms.',
      acceptedIds: ['aortic-arch'],
      hint: 'Look at the top curved arch rising above the heart chambers.',
    },
    {
      id: 'q-heart-pulmonary',
      targetName: 'Pulmonary Trunk',
      prompt: 'Identify the Pulmonary Trunk — carries deoxygenated blood from the right ventricle toward the lungs.',
      acceptedIds: ['pulmonary-trunk'],
      hint: 'Blue-tinted wide vessel emerging anteriorly in front of the aorta.',
    },
    {
      id: 'q-heart-svc',
      targetName: 'Superior Vena Cava',
      prompt: 'Select the Superior Vena Cava — returns venous blood from the upper body into the right atrium.',
      acceptedIds: ['superior-vena-cava'],
      hint: 'Vertical blue vessel entering the top of the right atrium.',
    },
    {
      id: 'q-heart-right-atrium',
      targetName: 'Right Atrium',
      prompt: 'Point to the Right Atrium — receives systemic venous blood and houses the SA pacemaker node.',
      acceptedIds: ['right-atrium'],
      hint: 'Upper chamber positioned on the anatomical right side below the superior vena cava.',
    },
    {
      id: 'q-heart-coronary',
      targetName: 'Coronary Artery (Left or Right)',
      prompt: 'Select either Coronary Artery supplying oxygenated blood directly to the heart muscle.',
      acceptedIds: ['left-coronary', 'right-coronary'],
      hint: 'Look for the branching light-colored vessels coursing across the anterior ventricular surface.',
    },
  ],
  lungs: [
    {
      id: 'q-lungs-trachea',
      targetName: 'Trachea',
      prompt: 'Identify the Trachea — the midline cartilaginous windpipe leading down to the bronchi.',
      acceptedIds: ['FMA7394'],
      hint: 'Central ringed vertical tube between the left and right lung apices.',
    },
    {
      id: 'q-lungs-right-apical',
      targetName: 'Right Apical Segment (S1)',
      prompt: 'Select the Right Apical Segment at the very top of the right lung.',
      acceptedIds: ['FMA7338'],
      hint: 'Superior-most peak on the anatomical right lung (viewer left in anterior view).',
    },
    {
      id: 'q-lungs-left-apex',
      targetName: 'Left Apicoposterior Segment (S1+2)',
      prompt: 'Locate the Left Apicoposterior Segment forming the top apex of the left lung.',
      acceptedIds: ['FMA7372'],
      hint: 'Top superior peak of the anatomical left lung (viewer right in anterior view).',
    },
    {
      id: 'q-lungs-right-middle',
      targetName: 'Right Middle Lobe (Lateral or Medial)',
      prompt: 'Point to a segment of the Right Middle Lobe (unique to the 3-lobed right lung).',
      acceptedIds: ['FMA7361', 'FMA7360'],
      hint: 'Teal-tinted middle region on the lower-anterior right lung.',
    },
    {
      id: 'q-lungs-lingula',
      targetName: 'Lingular Segment (Superior or Inferior)',
      prompt: 'Identify either Lingular Segment on the left lung bordering the cardiac notch.',
      acceptedIds: ['FMA7374', 'FMA7375'],
      hint: 'Located along the lower-anterior margin of the left upper lobe.',
    },
  ],
  ribcage: [
    {
      id: 'q-rib-sternum',
      targetName: 'Sternum',
      prompt: 'Select the Sternum (breastbone) shielding the anterior mediastinum.',
      acceptedIds: ['sternum'],
      hint: 'Flat vertical bone in the anterior midline.',
    },
    {
      id: 'q-rib-cartilage',
      targetName: 'Costal Cartilages',
      prompt: 'Identify the Costal Cartilages linking the anterior ribs to the sternum.',
      acceptedIds: ['costal_cartilages'],
      hint: 'Pale blue-grey cartilaginous bridges flanking the lower sternum.',
    },
    {
      id: 'q-rib-first',
      targetName: 'First Rib (Left or Right)',
      prompt: 'Locate either First Rib forming the superior thoracic aperture.',
      acceptedIds: ['rib_left_1', 'rib_right_1'],
      hint: 'Tightly curved topmost rib pair at the top of the ribcage.',
    },
    {
      id: 'q-rib-floating',
      targetName: 'Floating Rib (11th or 12th)',
      prompt: 'Point to any Floating Rib (11th or 12th rib) lacking anterior sternal attachment.',
      acceptedIds: ['rib_left_11', 'rib_right_11', 'rib_left_12', 'rib_right_12'],
      hint: 'Short lowest ribs hanging freely at the inferior posterior margin.',
    },
  ],
  skeleton: [
    {
      id: 'q-skel-mandible',
      targetName: 'Mandible',
      prompt: 'Identify the Mandible (lower jawbone) — the only freely movable bone of the skull.',
      acceptedIds: ['mandible'],
      hint: 'Located at the inferior front of the head.',
    },
    {
      id: 'q-skel-femur',
      targetName: 'Femur (Left or Right)',
      prompt: 'Select either Femur — the longest and strongest bone in the human body.',
      acceptedIds: ['left-femur', 'right-femur'],
      hint: 'Long thigh bone connecting the hip joint to the knee.',
    },
    {
      id: 'q-skel-humerus',
      targetName: 'Humerus (Left or Right)',
      prompt: 'Locate either Humerus — the long bone of the upper arm.',
      acceptedIds: ['left-humerus', 'right-humerus'],
      hint: 'Extends from the shoulder joint down to the elbow.',
    },
    {
      id: 'q-skel-pelvis',
      targetName: 'Hip Bone (Os Coxae)',
      prompt: 'Point to either Hip Bone forming the pelvic girdle.',
      acceptedIds: ['left-hip-bone', 'right-hip-bone'],
      hint: 'Large flared basin bones connecting the spine to the femurs.',
    },
    {
      id: 'q-skel-clavicle',
      targetName: 'Clavicle (Collarbone)',
      prompt: 'Select either Clavicle — the S-shaped strut bracing the shoulder.',
      acceptedIds: ['left-clavicle', 'right-clavicle'],
      hint: 'Horizontal bone directly above the first rib at the top of the chest.',
    },
  ],
};

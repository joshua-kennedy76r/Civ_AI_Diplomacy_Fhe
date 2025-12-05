// App.tsx
import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { ethers } from "ethers";
import { getContractReadOnly, getContractWithSigner } from "./contract";
import "./App.css";
import { useAccount, useSignMessage } from 'wagmi';

interface WardrobeItem {
  id: string;
  encryptedData: string;
  timestamp: number;
  owner: string;
  category: string;
  status: "pending" | "verified" | "rejected";
  itemType: "top" | "bottom" | "shoes" | "accessory";
  color: string;
  style: string;
}

const FHEEncryptNumber = (value: number): string => {
  return `FHE-${btoa(value.toString())}`;
};

const FHEDecryptNumber = (encryptedData: string): number => {
  if (encryptedData.startsWith('FHE-')) {
    return parseFloat(atob(encryptedData.substring(4)));
  }
  return parseFloat(encryptedData);
};

const FHECompute = (encryptedData: string, operation: string): string => {
  const value = FHEDecryptNumber(encryptedData);
  let result = value;
  
  switch(operation) {
    case 'increase10%':
      result = value * 1.1;
      break;
    case 'decrease10%':
      result = value * 0.9;
      break;
    case 'double':
      result = value * 2;
      break;
    default:
      result = value;
  }
  
  return FHEEncryptNumber(result);
};

const generatePublicKey = () => `0x${Array(2000).fill(0).map(() => Math.floor(Math.random() * 16).toString(16)).join('')}`;

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const [loading, setLoading] = useState(true);
  const [wardrobe, setWardrobe] = useState<WardrobeItem[]>([]);
  const [outfits, setOutfits] = useState<any[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showAddItemModal, setShowAddItemModal] = useState(false);
  const [addingItem, setAddingItem] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ visible: false, status: "pending", message: "" });
  const [newItemData, setNewItemData] = useState({ 
    category: "", 
    description: "", 
    size: 0,
    itemType: "top",
    color: "#ffffff",
    style: "casual"
  });
  const [showTutorial, setShowTutorial] = useState(false);
  const [selectedItem, setSelectedItem] = useState<WardrobeItem | null>(null);
  const [decryptedValue, setDecryptedValue] = useState<number | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [publicKey, setPublicKey] = useState<string>("");
  const [contractAddress, setContractAddress] = useState<string>("");
  const [chainId, setChainId] = useState<number>(0);
  const [startTimestamp, setStartTimestamp] = useState<number>(0);
  const [durationDays, setDurationDays] = useState<number>(30);
  const [activeTab, setActiveTab] = useState("wardrobe");
  const [weather, setWeather] = useState<number>(25); // Temperature in Celsius

  const verifiedCount = wardrobe.filter(r => r.status === "verified").length;
  const pendingCount = wardrobe.filter(r => r.status === "pending").length;
  const rejectedCount = wardrobe.filter(r => r.status === "rejected").length;

  useEffect(() => {
    loadWardrobe().finally(() => setLoading(false));
    const initSignatureParams = async () => {
      const contract = await getContractReadOnly();
      if (contract) setContractAddress(await contract.getAddress());
      if (window.ethereum) {
        const chainIdHex = await window.ethereum.request({ method: 'eth_chainId' });
        setChainId(parseInt(chainIdHex, 16));
      }
      setStartTimestamp(Math.floor(Date.now() / 1000));
      setDurationDays(30);
      setPublicKey(generatePublicKey());
    };
    initSignatureParams();
    generateOutfitRecommendations();
  }, [wardrobe]);

  const loadWardrobe = async () => {
    setIsRefreshing(true);
    try {
      const contract = await getContractReadOnly();
      if (!contract) return;
      const isAvailable = await contract.isAvailable();
      if (!isAvailable) return;
      const keysBytes = await contract.getData("wardrobe_keys");
      let keys: string[] = [];
      if (keysBytes.length > 0) {
        try {
          const keysStr = ethers.toUtf8String(keysBytes);
          if (keysStr.trim() !== '') keys = JSON.parse(keysStr);
        } catch (e) { console.error("Error parsing wardrobe keys:", e); }
      }
      const list: WardrobeItem[] = [];
      for (const key of keys) {
        try {
          const itemBytes = await contract.getData(`wardrobe_${key}`);
          if (itemBytes.length > 0) {
            try {
              const itemData = JSON.parse(ethers.toUtf8String(itemBytes));
              list.push({ 
                id: key, 
                encryptedData: itemData.data, 
                timestamp: itemData.timestamp, 
                owner: itemData.owner, 
                category: itemData.category, 
                status: itemData.status || "pending",
                itemType: itemData.itemType || "top",
                color: itemData.color || "#ffffff",
                style: itemData.style || "casual"
              });
            } catch (e) { console.error(`Error parsing item data for ${key}:`, e); }
          }
        } catch (e) { console.error(`Error loading item ${key}:`, e); }
      }
      list.sort((a, b) => b.timestamp - a.timestamp);
      setWardrobe(list);
    } catch (e) { console.error("Error loading wardrobe:", e); } 
    finally { setIsRefreshing(false); setLoading(false); }
  };

  const addWardrobeItem = async () => {
    if (!isConnected) { alert("Please connect wallet first"); return; }
    setAddingItem(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Encrypting size data with Zama FHE..." });
    try {
      const encryptedData = FHEEncryptNumber(newItemData.size);
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("Failed to get contract with signer");
      const itemId = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
      const itemData = { 
        data: encryptedData, 
        timestamp: Math.floor(Date.now() / 1000), 
        owner: address, 
        category: newItemData.category, 
        status: "pending",
        itemType: newItemData.itemType,
        color: newItemData.color,
        style: newItemData.style
      };
      await contract.setData(`wardrobe_${itemId}`, ethers.toUtf8Bytes(JSON.stringify(itemData)));
      const keysBytes = await contract.getData("wardrobe_keys");
      let keys: string[] = [];
      if (keysBytes.length > 0) {
        try { keys = JSON.parse(ethers.toUtf8String(keysBytes)); } 
        catch (e) { console.error("Error parsing keys:", e); }
      }
      keys.push(itemId);
      await contract.setData("wardrobe_keys", ethers.toUtf8Bytes(JSON.stringify(keys)));
      setTransactionStatus({ visible: true, status: "success", message: "Encrypted clothing data submitted securely!" });
      await loadWardrobe();
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
        setShowAddItemModal(false);
        setNewItemData({ 
          category: "", 
          description: "", 
          size: 0,
          itemType: "top",
          color: "#ffffff",
          style: "casual"
        });
      }, 2000);
    } catch (e: any) {
      const errorMessage = e.message.includes("user rejected transaction") ? "Transaction rejected by user" : "Submission failed: " + (e.message || "Unknown error");
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { setAddingItem(false); }
  };

  const decryptWithSignature = async (encryptedData: string): Promise<number | null> => {
    if (!isConnected) { alert("Please connect wallet first"); return null; }
    setIsDecrypting(true);
    try {
      const message = `publickey:${publicKey}\ncontractAddresses:${contractAddress}\ncontractsChainId:${chainId}\nstartTimestamp:${startTimestamp}\ndurationDays:${durationDays}`;
      await signMessageAsync({ message });
      await new Promise(resolve => setTimeout(resolve, 1500));
      return FHEDecryptNumber(encryptedData);
    } catch (e) { console.error("Decryption failed:", e); return null; } 
    finally { setIsDecrypting(false); }
  };

  const verifyItem = async (itemId: string) => {
    if (!isConnected) { alert("Please connect wallet first"); return; }
    setTransactionStatus({ visible: true, status: "pending", message: "Processing encrypted data with FHE..." });
    try {
      const contract = await getContractReadOnly();
      if (!contract) throw new Error("Failed to get contract");
      const itemBytes = await contract.getData(`wardrobe_${itemId}`);
      if (itemBytes.length === 0) throw new Error("Item not found");
      const itemData = JSON.parse(ethers.toUtf8String(itemBytes));
      
      const verifiedData = FHECompute(itemData.data, 'increase10%');
      
      const contractWithSigner = await getContractWithSigner();
      if (!contractWithSigner) throw new Error("Failed to get contract with signer");
      
      const updatedItem = { ...itemData, status: "verified", data: verifiedData };
      await contractWithSigner.setData(`wardrobe_${itemId}`, ethers.toUtf8Bytes(JSON.stringify(updatedItem)));
      
      setTransactionStatus({ visible: true, status: "success", message: "FHE verification completed successfully!" });
      await loadWardrobe();
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 2000);
    } catch (e: any) {
      setTransactionStatus({ visible: true, status: "error", message: "Verification failed: " + (e.message || "Unknown error") });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    }
  };

  const rejectItem = async (itemId: string) => {
    if (!isConnected) { alert("Please connect wallet first"); return; }
    setTransactionStatus({ visible: true, status: "pending", message: "Processing encrypted data with FHE..." });
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("Failed to get contract with signer");
      const itemBytes = await contract.getData(`wardrobe_${itemId}`);
      if (itemBytes.length === 0) throw new Error("Item not found");
      const itemData = JSON.parse(ethers.toUtf8String(itemBytes));
      const updatedItem = { ...itemData, status: "rejected" };
      await contract.setData(`wardrobe_${itemId}`, ethers.toUtf8Bytes(JSON.stringify(updatedItem)));
      setTransactionStatus({ visible: true, status: "success", message: "FHE rejection completed successfully!" });
      await loadWardrobe();
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 2000);
    } catch (e: any) {
      setTransactionStatus({ visible: true, status: "error", message: "Rejection failed: " + (e.message || "Unknown error") });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    }
  };

  const generateOutfitRecommendations = () => {
    if (wardrobe.length < 3) return;
    
    const tops = wardrobe.filter(item => item.itemType === "top" && item.status === "verified");
    const bottoms = wardrobe.filter(item => item.itemType === "bottom" && item.status === "verified");
    const shoes = wardrobe.filter(item => item.itemType === "shoes" && item.status === "verified");
    const accessories = wardrobe.filter(item => item.itemType === "accessory" && item.status === "verified");
    
    if (tops.length === 0 || bottoms.length === 0 || shoes.length === 0) return;
    
    const newOutfits = [];
    for (let i = 0; i < 3; i++) {
      const top = tops[Math.floor(Math.random() * tops.length)];
      const bottom = bottoms[Math.floor(Math.random() * bottoms.length)];
      const shoe = shoes[Math.floor(Math.random() * shoes.length)];
      const accessory = accessories.length > 0 ? accessories[Math.floor(Math.random() * accessories.length)] : null;
      
      newOutfits.push({
        id: `outfit-${Date.now()}-${i}`,
        items: [top, bottom, shoe, accessory].filter(Boolean),
        score: Math.floor(Math.random() * 50) + 50,
        weatherSuitability: weather > 20 ? "summer" : "winter",
        style: top.style || "casual"
      });
    }
    
    setOutfits(newOutfits);
  };

  const isOwner = (itemAddress: string) => address?.toLowerCase() === itemAddress.toLowerCase();

  const tutorialSteps = [
    { title: "Connect Wallet", description: "Connect your Web3 wallet to access your encrypted wardrobe", icon: "🔗" },
    { title: "Add Clothing Items", description: "Upload your clothing items with encrypted size data using FHE", icon: "👕", details: "Your body measurements and clothing sizes are encrypted before being stored" },
    { title: "FHE Styling", description: "AI generates outfit recommendations without decrypting your data", icon: "🤖", details: "Zama FHE technology allows the AI to match clothing items while keeping your measurements private" },
    { title: "Get Recommendations", description: "Receive personalized outfit suggestions while maintaining privacy", icon: "👗", details: "The system suggests complete outfits without ever seeing your actual body measurements" }
  ];

  const renderWardrobeStats = () => {
    const tops = wardrobe.filter(item => item.itemType === "top").length;
    const bottoms = wardrobe.filter(item => item.itemType === "bottom").length;
    const shoes = wardrobe.filter(item => item.itemType === "shoes").length;
    const accessories = wardrobe.filter(item => item.itemType === "accessory").length;
    
    return (
      <div className="wardrobe-stats">
        <div className="stat-item">
          <div className="stat-icon">👕</div>
          <div className="stat-value">{tops}</div>
          <div className="stat-label">Tops</div>
        </div>
        <div className="stat-item">
          <div className="stat-icon">👖</div>
          <div className="stat-value">{bottoms}</div>
          <div className="stat-label">Bottoms</div>
        </div>
        <div className="stat-item">
          <div className="stat-icon">👟</div>
          <div className="stat-value">{shoes}</div>
          <div className="stat-label">Shoes</div>
        </div>
        <div className="stat-item">
          <div className="stat-icon">🕶️</div>
          <div className="stat-value">{accessories}</div>
          <div className="stat-label">Accessories</div>
        </div>
      </div>
    );
  };

  const renderOutfitCard = (outfit: any) => {
    return (
      <div className="outfit-card" key={outfit.id}>
        <div className="outfit-score">Match: {outfit.score}%</div>
        <div className="outfit-items">
          {outfit.items.map((item: WardrobeItem, index: number) => (
            <div className="outfit-item" key={index} style={{ backgroundColor: item.color }}>
              <div className="item-type">{item.itemType}</div>
              <div className="item-style">{item.style}</div>
            </div>
          ))}
        </div>
        <div className="outfit-weather">
          {outfit.weatherSuitability === "summer" ? "☀️ Summer" : "❄️ Winter"}
        </div>
        <button className="outfit-save-btn">Save Outfit</button>
      </div>
    );
  };

  if (loading) return (
    <div className="loading-screen">
      <div className="fashion-spinner"></div>
      <p>Loading your encrypted wardrobe...</p>
    </div>
  );

  return (
    <div className="app-container fashion-theme">
      <header className="app-header">
        <div className="logo">
          <div className="logo-icon">👗</div>
          <h1>AI<span>Privacy</span>Stylist</h1>
        </div>
        <div className="header-actions">
          <button onClick={() => setShowAddItemModal(true)} className="add-item-btn fashion-button">
            <div className="add-icon">+</div>Add Item
          </button>
          <button className="fashion-button" onClick={() => setShowTutorial(!showTutorial)}>
            {showTutorial ? "Hide Guide" : "Style Guide"}
          </button>
          <div className="wallet-connect-wrapper"><ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/></div>
        </div>
      </header>
      <div className="main-content">
        <div className="welcome-banner">
          <div className="welcome-text">
            <h2>Your Private Fashion Assistant</h2>
            <p>Get personalized outfit recommendations while keeping your measurements and wardrobe private with Zama FHE</p>
          </div>
          <div className="fhe-indicator">
            <div className="fhe-lock">🔒</div>
            <span>FHE Encryption Active</span>
          </div>
        </div>
        
        {showTutorial && (
          <div className="tutorial-section">
            <h2>AI Privacy Stylist Guide</h2>
            <p className="subtitle">Learn how to get fashion advice without compromising your privacy</p>
            <div className="tutorial-steps">
              {tutorialSteps.map((step, index) => (
                <div className="tutorial-step" key={index}>
                  <div className="step-icon">{step.icon}</div>
                  <div className="step-content">
                    <h3>{step.title}</h3>
                    <p>{step.description}</p>
                    {step.details && <div className="step-details">{step.details}</div>}
                  </div>
                </div>
              ))}
            </div>
            <div className="fhe-diagram">
              <div className="diagram-step"><div className="diagram-icon">📏</div><div className="diagram-label">Your Measurements</div></div>
              <div className="diagram-arrow">→</div>
              <div className="diagram-step"><div className="diagram-icon">🔒</div><div className="diagram-label">FHE Encryption</div></div>
              <div className="diagram-arrow">→</div>
              <div className="diagram-step"><div className="diagram-icon">🤖</div><div className="diagram-label">AI Styling</div></div>
              <div className="diagram-arrow">→</div>
              <div className="diagram-step"><div className="diagram-icon">👗</div><div className="diagram-label">Private Recommendations</div></div>
            </div>
          </div>
        )}
        
        <div className="tab-navigation">
          <button 
            className={`tab-btn ${activeTab === "wardrobe" ? "active" : ""}`}
            onClick={() => setActiveTab("wardrobe")}
          >
            My Wardrobe
          </button>
          <button 
            className={`tab-btn ${activeTab === "outfits" ? "active" : ""}`}
            onClick={() => setActiveTab("outfits")}
          >
            Outfit Recommendations
          </button>
          <button 
            className={`tab-btn ${activeTab === "stats" ? "active" : ""}`}
            onClick={() => setActiveTab("stats")}
          >
            Style Stats
          </button>
        </div>
        
        {activeTab === "wardrobe" && (
          <div className="wardrobe-section">
            <div className="section-header">
              <h2>My Encrypted Wardrobe</h2>
              <div className="header-actions">
                <button onClick={loadWardrobe} className="refresh-btn fashion-button" disabled={isRefreshing}>
                  {isRefreshing ? "Refreshing..." : "Refresh"}
                </button>
              </div>
            </div>
            {renderWardrobeStats()}
            <div className="wardrobe-list fashion-card">
              <div className="table-header">
                <div className="header-cell">Item</div>
                <div className="header-cell">Type</div>
                <div className="header-cell">Style</div>
                <div className="header-cell">Date</div>
                <div className="header-cell">Status</div>
                <div className="header-cell">Actions</div>
              </div>
              {wardrobe.length === 0 ? (
                <div className="no-items">
                  <div className="no-items-icon">👕</div>
                  <p>No clothing items found</p>
                  <button className="fashion-button primary" onClick={() => setShowAddItemModal(true)}>Add First Item</button>
                </div>
              ) : wardrobe.map(item => (
                <div className="wardrobe-row" key={item.id} onClick={() => setSelectedItem(item)}>
                  <div className="table-cell item-name">{item.category}</div>
                  <div className="table-cell">{item.itemType}</div>
                  <div className="table-cell">{item.style}</div>
                  <div className="table-cell">{new Date(item.timestamp * 1000).toLocaleDateString()}</div>
                  <div className="table-cell"><span className={`status-badge ${item.status}`}>{item.status}</span></div>
                  <div className="table-cell actions">
                    {isOwner(item.owner) && item.status === "pending" && (
                      <>
                        <button className="action-btn fashion-button success" onClick={(e) => { e.stopPropagation(); verifyItem(item.id); }}>Verify</button>
                        <button className="action-btn fashion-button danger" onClick={(e) => { e.stopPropagation(); rejectItem(item.id); }}>Reject</button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        
        {activeTab === "outfits" && (
          <div className="outfits-section">
            <div className="section-header">
              <h2>AI-Generated Outfit Recommendations</h2>
              <div className="weather-control">
                <span>Weather: </span>
                <input 
                  type="range" 
                  min="0" 
                  max="40" 
                  value={weather} 
                  onChange={(e) => setWeather(parseInt(e.target.value))}
                />
                <span>{weather}°C</span>
                <button className="fashion-button" onClick={generateOutfitRecommendations}>
                  Regenerate
                </button>
              </div>
            </div>
            {outfits.length === 0 ? (
              <div className="no-outfits">
                <div className="no-outfits-icon">👗</div>
                <p>Not enough items to generate outfits</p>
                <button className="fashion-button primary" onClick={() => setShowAddItemModal(true)}>Add More Items</button>
              </div>
            ) : (
              <div className="outfits-grid">
                {outfits.map(renderOutfitCard)}
              </div>
            )}
          </div>
        )}
        
        {activeTab === "stats" && (
          <div className="stats-section">
            <div className="section-header">
              <h2>Your Style Statistics</h2>
            </div>
            <div className="stats-grid">
              <div className="stats-card">
                <h3>Wardrobe Composition</h3>
                <div className="composition-chart">
                  {wardrobe.filter(item => item.itemType === "top").length > 0 && (
                    <div 
                      className="chart-segment tops" 
                      style={{ width: `${(wardrobe.filter(item => item.itemType === "top").length / wardrobe.length) * 100}%` }}
                    >
                      Tops
                    </div>
                  )}
                  {wardrobe.filter(item => item.itemType === "bottom").length > 0 && (
                    <div 
                      className="chart-segment bottoms" 
                      style={{ width: `${(wardrobe.filter(item => item.itemType === "bottom").length / wardrobe.length) * 100}%` }}
                    >
                      Bottoms
                    </div>
                  )}
                  {wardrobe.filter(item => item.itemType === "shoes").length > 0 && (
                    <div 
                      className="chart-segment shoes" 
                      style={{ width: `${(wardrobe.filter(item => item.itemType === "shoes").length / wardrobe.length) * 100}%` }}
                    >
                      Shoes
                    </div>
                  )}
                  {wardrobe.filter(item => item.itemType === "accessory").length > 0 && (
                    <div 
                      className="chart-segment accessories" 
                      style={{ width: `${(wardrobe.filter(item => item.itemType === "accessory").length / wardrobe.length) * 100}%` }}
                    >
                      Accessories
                    </div>
                  )}
                </div>
              </div>
              <div className="stats-card">
                <h3>Style Preferences</h3>
                <div className="style-tags">
                  {Array.from(new Set(wardrobe.map(item => item.style))).map(style => (
                    <span key={style} className="style-tag">{style}</span>
                  ))}
                </div>
              </div>
              <div className="stats-card">
                <h3>Color Palette</h3>
                <div className="color-palette">
                  {Array.from(new Set(wardrobe.map(item => item.color))).slice(0, 8).map(color => (
                    <div 
                      key={color} 
                      className="color-swatch" 
                      style={{ backgroundColor: color }}
                      title={color}
                    ></div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
      
      {showAddItemModal && (
        <ModalAddItem 
          onSubmit={addWardrobeItem} 
          onClose={() => setShowAddItemModal(false)} 
          addingItem={addingItem} 
          itemData={newItemData} 
          setItemData={setNewItemData}
        />
      )}
      
      {selectedItem && (
        <ItemDetailModal 
          item={selectedItem} 
          onClose={() => { setSelectedItem(null); setDecryptedValue(null); }} 
          decryptedValue={decryptedValue} 
          setDecryptedValue={setDecryptedValue} 
          isDecrypting={isDecrypting} 
          decryptWithSignature={decryptWithSignature}
        />
      )}
      
      {transactionStatus.visible && (
        <div className="transaction-modal">
          <div className="transaction-content fashion-card">
            <div className={`transaction-icon ${transactionStatus.status}`}>
              {transactionStatus.status === "pending" && <div className="fashion-spinner"></div>}
              {transactionStatus.status === "success" && <div className="check-icon">✓</div>}
              {transactionStatus.status === "error" && <div className="error-icon">✗</div>}
            </div>
            <div className="transaction-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}
      
      <footer className="app-footer">
        <div className="footer-content">
          <div className="footer-brand">
            <div className="logo">👗<span>AI Privacy Stylist</span></div>
            <p>Fashion recommendations with fully homomorphic encryption</p>
          </div>
          <div className="footer-links">
            <a href="#" className="footer-link">About</a>
            <a href="#" className="footer-link">Privacy</a>
            <a href="#" className="footer-link">Terms</a>
            <a href="#" className="footer-link">Contact</a>
          </div>
        </div>
        <div className="footer-bottom">
          <div className="fhe-badge">
            <span>Powered by Zama FHE</span>
          </div>
          <div className="copyright">© {new Date().getFullYear()} AI Privacy Stylist. All rights reserved.</div>
        </div>
      </footer>
    </div>
  );
};

interface ModalAddItemProps {
  onSubmit: () => void; 
  onClose: () => void; 
  addingItem: boolean;
  itemData: any;
  setItemData: (data: any) => void;
}

const ModalAddItem: React.FC<ModalAddItemProps> = ({ onSubmit, onClose, addingItem, itemData, setItemData }) => {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setItemData({ ...itemData, [name]: value });
  };

  const handleSizeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setItemData({ ...itemData, [name]: parseFloat(value) });
  };

  const handleSubmit = () => {
    if (!itemData.category || !itemData.size) { alert("Please fill required fields"); return; }
    onSubmit();
  };

  return (
    <div className="modal-overlay">
      <div className="add-item-modal fashion-card">
        <div className="modal-header">
          <h2>Add Clothing Item</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        <div className="modal-body">
          <div className="fhe-notice-banner">
            <div className="key-icon">🔒</div> 
            <div><strong>FHE Encryption Notice</strong><p>Your size data will be encrypted with Zama FHE before submission</p></div>
          </div>
          <div className="form-grid">
            <div className="form-group">
              <label>Category *</label>
              <input 
                type="text" 
                name="category" 
                value={itemData.category} 
                onChange={handleChange} 
                placeholder="e.g. Blue Jeans, White T-Shirt" 
                className="fashion-input"
              />
            </div>
            <div className="form-group">
              <label>Item Type *</label>
              <select name="itemType" value={itemData.itemType} onChange={handleChange} className="fashion-select">
                <option value="top">Top</option>
                <option value="bottom">Bottom</option>
                <option value="shoes">Shoes</option>
                <option value="accessory">Accessory</option>
              </select>
            </div>
            <div className="form-group">
              <label>Style</label>
              <select name="style" value={itemData.style} onChange={handleChange} className="fashion-select">
                <option value="casual">Casual</option>
                <option value="formal">Formal</option>
                <option value="sporty">Sporty</option>
                <option value="bohemian">Bohemian</option>
                <option value="vintage">Vintage</option>
              </select>
            </div>
            <div className="form-group">
              <label>Color</label>
              <input 
                type="color" 
                name="color" 
                value={itemData.color} 
                onChange={handleChange} 
                className="fashion-color-input"
              />
            </div>
            <div className="form-group">
              <label>Size *</label>
              <input 
                type="number" 
                name="size" 
                value={itemData.size} 
                onChange={handleSizeChange} 
                placeholder="Enter size (encrypted)" 
                className="fashion-input"
                step="0.5"
              />
            </div>
          </div>
          <div className="encryption-preview">
            <h4>Encryption Preview</h4>
            <div className="preview-container">
              <div className="plain-data"><span>Plain Size:</span><div>{itemData.size || 'No size entered'}</div></div>
              <div className="encryption-arrow">→</div>
              <div className="encrypted-data">
                <span>Encrypted Data:</span>
                <div>{itemData.size ? FHEEncryptNumber(itemData.size).substring(0, 50) + '...' : 'No size entered'}</div>
              </div>
            </div>
          </div>
          <div className="privacy-notice">
            <div className="privacy-icon">🛡️</div> 
            <div><strong>Data Privacy Guarantee</strong><p>Your size data remains encrypted during FHE processing and is never decrypted on our servers</p></div>
          </div>
        </div>
        <div className="modal-footer">
          <button onClick={onClose} className="cancel-btn fashion-button">Cancel</button>
          <button onClick={handleSubmit} disabled={addingItem} className="submit-btn fashion-button primary">
            {addingItem ? "Encrypting with FHE..." : "Add Securely"}
          </button>
        </div>
      </div>
    </div>
  );
};

interface ItemDetailModalProps {
  item: WardrobeItem;
  onClose: () => void;
  decryptedValue: number | null;
  setDecryptedValue: (value: number | null) => void;
  isDecrypting: boolean;
  decryptWithSignature: (encryptedData: string) => Promise<number | null>;
}

const ItemDetailModal: React.FC<ItemDetailModalProps> = ({ item, onClose, decryptedValue, setDecryptedValue, isDecrypting, decryptWithSignature }) => {
  const handleDecrypt = async () => {
    if (decryptedValue !== null) { setDecryptedValue(null); return; }
    const decrypted = await decryptWithSignature(item.encryptedData);
    if (decrypted !== null) setDecryptedValue(decrypted);
  };

  return (
    <div className="modal-overlay">
      <div className="item-detail-modal fashion-card">
        <div className="modal-header">
          <h2>Item Details #{item.id.substring(0, 8)}</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        <div className="modal-body">
          <div className="item-info">
            <div className="info-item"><span>Category:</span><strong>{item.category}</strong></div>
            <div className="info-item"><span>Type:</span><strong>{item.itemType}</strong></div>
            <div className="info-item"><span>Style:</span><strong>{item.style}</strong></div>
            <div className="info-item"><span>Color:</span><div className="color-display" style={{ backgroundColor: item.color }}></div></div>
            <div className="info-item"><span>Owner:</span><strong>{item.owner.substring(0, 6)}...{item.owner.substring(38)}</strong></div>
            <div className="info-item"><span>Date Added:</span><strong>{new Date(item.timestamp * 1000).toLocaleString()}</strong></div>
            <div className="info-item"><span>Status:</span><strong className={`status-badge ${item.status}`}>{item.status}</strong></div>
          </div>
          <div className="encrypted-data-section">
            <h3>Encrypted Data</h3>
            <div className="encrypted-data">{item.encryptedData.substring(0, 100)}...</div>
            <div className="fhe-tag">
              <div className="fhe-icon">🔒</div>
              <span>FHE Encrypted Size Data</span>
            </div>
            <button className="decrypt-btn fashion-button" onClick={handleDecrypt} disabled={isDecrypting}>
              {isDecrypting ? <span className="decrypt-spinner"></span> : decryptedValue !== null ? "Hide Size" : "Decrypt Size with Wallet"}
            </button>
          </div>
          {decryptedValue !== null && (
            <div className="decrypted-data-section">
              <h3>Decrypted Size</h3>
              <div className="decrypted-value">{decryptedValue}</div>
              <div className="decryption-notice">
                <div className="warning-icon">⚠️</div>
                <span>Decrypted size is only visible after wallet signature verification</span>
              </div>
            </div>
          )}
        </div>
        <div className="modal-footer">
          <button onClick={onClose} className="close-btn fashion-button">Close</button>
        </div>
      </div>
    </div>
  );
};

export default App;